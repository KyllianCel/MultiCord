import {
    ChatInputCommandInteraction,
    SlashCommandBuilder,
    AutocompleteInteraction,
    ComponentType,
    MessageFlags,
    InteractionContextType
} from 'discord.js'
import {
    GuildQueue,
    checkSameVoiceChannel,
    generateCardData,
    loopLabel,
    nextLoopMode,
    refreshNowPlayingCard
} from '../../utils/music.js'

const MAX_PLAYLIST_TRACKS = 200
const MAX_QUEUE_SIZE = 500
const PLAY_COOLDOWN_MS = 3000
const ALLOWED_AUDIO_HOSTS = new Set([
    'deezer.com',
    'www.deezer.com',
    'deezer.page.link',
    'link.deezer.com',
    'soundcloud.com',
    'www.soundcloud.com',
    'm.soundcloud.com',
    'on.soundcloud.com'
])

const playCooldowns = new Map<string, number>()

function validateAudioUrl(input: string): { isUrl: boolean; valid: boolean } {
    const looksLikeUrl = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(input)
    if (!looksLikeUrl) return { isUrl: false, valid: true }

    try {
        const parsed = new URL(input)
        if (parsed.protocol !== 'https:') return { isUrl: true, valid: false }
        const host = parsed.hostname.toLowerCase()
        return { isUrl: true, valid: ALLOWED_AUDIO_HOSTS.has(host) }
    } catch {
        return { isUrl: true, valid: false }
    }
}

export default {
    data: new SlashCommandBuilder()
        .setName('play')
        .setDescription('Joue une musique ou une playlist')
        .addStringOption(option =>
            option
                .setName('recherche')
                .setDescription('Titre ou URL Deezer (piste, album, playlist)')
                .setRequired(true)
                .setAutocomplete(true)
        )
        .setContexts(InteractionContextType.Guild),

    async autocomplete(interaction: AutocompleteInteraction) {
        const client = interaction.client as any
        const shoukaku = client.shoukaku
        const focusedValue = interaction.options.getFocused()
        if (!focusedValue || focusedValue.length < 3 || focusedValue.startsWith('http')) {
            return interaction.respond([])
        }

        try {
            const node = shoukaku.nodes.get('LocalNode') || [...shoukaku.nodes.values()][0]
            if (!node) return interaction.respond([])

            const extractTracks = (res: any): any[] => {
                if (!res || res.loadType === 'error' || res.loadType === 'empty' || !res.data) return []
                const raw = Array.isArray(res.data) ? res.data : (res.data as any).tracks || []
                return raw.filter(
                    (track: any) =>
                        track?.info &&
                        !track.info.identifier.includes('preview') &&
                        track.info.length > 31000
                )
            }

            const filteredResults = extractTracks(
                await node.rest.resolve(`dzsearch:${focusedValue}`).catch(() => null)
            ).slice(0, 10)

            return interaction.respond(
                filteredResults.map((track: any) => ({
                    name: `${track.info.title} - ${track.info.author}`.slice(0, 100),
                    value: (track.info.uri || track.info.identifier).slice(0, 100)
                }))
            )
        } catch {
            return interaction.respond([])
        }
    },

    async execute(interaction: ChatInputCommandInteraction) {
        const client = interaction.client as any
        const shoukaku = client.shoukaku
        const query = interaction.options.getString('recherche', true).trim()
        const voiceChannel = (interaction.member as any)?.voice?.channel
        const guildId = interaction.guildId!
        const idleTimers: Map<string, NodeJS.Timeout> = client.idleTimers

        const voiceError = checkSameVoiceChannel(interaction)
        if (voiceError || !voiceChannel) {
            return interaction.reply({
                content: voiceError || '❌ Tu dois être en vocal !',
                flags: [MessageFlags.Ephemeral]
            })
        }

        // Validation anti-SSRF sur les URLs entrantes
        const urlCheck = validateAudioUrl(query)
        if (urlCheck.isUrl && !urlCheck.valid) {
            return interaction.reply({
                content: '❌ URL non autorisée. Utilise un lien HTTPS Deezer (ou SoundCloud) ou tape un titre.',
                flags: [MessageFlags.Ephemeral]
            })
        }

        // Cooldown anti-spam par utilisateur (3 s)
        const now = Date.now()
        const lastUsed = playCooldowns.get(interaction.user.id) ?? 0
        if (now - lastUsed < PLAY_COOLDOWN_MS) {
            const waitSec = Math.ceil((PLAY_COOLDOWN_MS - (now - lastUsed)) / 1000)
            return interaction.reply({
                content: `⏳ Patiente encore ${waitSec}s avant de relancer \`/play\`.`,
                flags: [MessageFlags.Ephemeral]
            })
        }
        playCooldowns.set(interaction.user.id, now)
        if (playCooldowns.size > 500) {
            for (const [uid, ts] of playCooldowns) {
                if (now - ts > PLAY_COOLDOWN_MS * 10) playCooldowns.delete(uid)
            }
        }

        // Annulation du timer d'inactivité si une commande est tapée
        if (idleTimers.has(guildId)) {
            clearTimeout(idleTimers.get(guildId))
            idleTimers.delete(guildId)
        }

        const node = shoukaku.nodes.get('LocalNode') || [...shoukaku.nodes.values()][0]
        if (!node) {
            return interaction.reply({
                content: '❌ Serveur musical indisponible.',
                flags: [MessageFlags.Ephemeral]
            })
        }

        let queue: GuildQueue | undefined = client.queues.get(guildId)
        let player = shoukaku.players.get(guildId)

        const isValidTrack = (t: any) =>
            t?.info && !t.info.identifier.includes('preview') && (t.info.isStream || t.info.length > 31000)

        const resolveTracks = async (
            q: string
        ): Promise<{ tracks: any[]; playlistName?: string }> => {
            const isUrl = q.startsWith('http')
            let res = await node.rest.resolve(isUrl ? q : `dzsearch:${q}`).catch(() => null)

            if (!res || res.loadType === 'error' || res.loadType === 'empty' || !res.data) {
                if (!isUrl) {
                    res = await node.rest.resolve(`scsearch:${q}`).catch(() => null)
                }
            }

            if (!res || res.loadType === 'error' || res.loadType === 'empty' || !res.data) {
                return { tracks: [] }
            }

            // Playlist ou album complet
            if (res.loadType === 'playlist' && Array.isArray((res.data as any).tracks)) {
                const valid = (res.data as any).tracks
                    .filter(isValidTrack)
                    .slice(0, MAX_PLAYLIST_TRACKS)
                return {
                    tracks: valid,
                    playlistName: (res.data as any).info?.name || 'Playlist'
                }
            }

            // Recherche (tableau) ou piste unique
            const data: any = res.data
            if (Array.isArray(data)) {
                const first = data.find(isValidTrack)
                return { tracks: first ? [first] : [] }
            }
            if (Array.isArray(data.tracks)) {
                const first = data.tracks.find(isValidTrack)
                return { tracks: first ? [first] : [] }
            }
            return { tracks: isValidTrack(data) ? [data] : [] }
        }

        const botInVoice = interaction.guild?.members.me?.voice.channelId

        // Le bot est déjà dans le salon
        if (player && queue && botInVoice) {
            await interaction.deferReply()

            const { tracks, playlistName } = await resolveTracks(query)
            if (tracks.length === 0) {
                return interaction.editReply('❌ Impossible de trouver une version complète.')
            }

            const wasEmpty = queue.tracks.length === 0
            const remainingSlots = MAX_QUEUE_SIZE - queue.tracks.length
            if (remainingSlots <= 0) {
                return interaction.editReply(
                    `❌ La file d'attente a atteint sa limite maximale (**${MAX_QUEUE_SIZE}** pistes).`
                )
            }

            const tracksToAdd = tracks.slice(0, remainingSlots)
            for (const t of tracksToAdd) {
                queue.tracks.push({ trackData: t, requester: interaction.user })
            }

            // Si la file était vide (période d'inactivité), on relance la lecture immédiatement
            if (wasEmpty) {
                queue.paused = false
                await player.setPaused(false).catch(() => {})
                await player.playTrack({ track: { encoded: tracksToAdd[0].encoded } })
                await this.sendNewCard(client, guildId, tracksToAdd[0], interaction.user, interaction)
                if (playlistName && tracksToAdd.length > 1) {
                    await interaction.followUp(
                        `✅ Playlist **${playlistName}** ajoutée (**${tracksToAdd.length}** pistes) par <@${interaction.user.id}> !`
                    )
                }
                return
            }

            await refreshNowPlayingCard(client, guildId)

            if (playlistName) {
                return interaction.editReply(
                    `✅ Playlist **${playlistName}** ajoutée (**${tracksToAdd.length}** pistes) à la file par <@${interaction.user.id}> !`
                )
            }
            return interaction.editReply(
                `✅ **${tracksToAdd[0].info.title}** ajouté à la file par <@${interaction.user.id}> !`
            )
        }

        // Première connexion ou bot déconnecté
        await interaction.deferReply()

        try {
            await shoukaku.leaveVoiceChannel(guildId).catch(() => {})
            shoukaku.players.delete(guildId)
            client.queues.delete(guildId)

            const { tracks, playlistName } = await resolveTracks(query)
            if (tracks.length === 0) {
                return interaction.editReply('❌ Impossible de trouver une version complète.')
            }

            queue = {
                tracks: tracks.map(t => ({ trackData: t, requester: interaction.user })),
                channel: interaction.channel,
                message: null,
                collector: null,
                loop: 'off',
                volume: 100,
                paused: false
            }
            client.queues.set(guildId, queue)

            player = await shoukaku.joinVoiceChannel({
                guildId,
                channelId: voiceChannel.id,
                shardId: 0,
                deaf: true
            })

            player.on('exception', (err: any) => {
                console.error('[play] Erreur lecture Lavalink :', err)
            })

            player.on('closed', () => {
                const q: GuildQueue | undefined = client.queues.get(guildId)
                if (q?.collector) q.collector.stop()
                if (q && q.message) q.message.edit({ components: [] }).catch(() => {})
                if (idleTimers.has(guildId)) {
                    clearTimeout(idleTimers.get(guildId))
                    idleTimers.delete(guildId)
                }
                client.queues.delete(guildId)
                shoukaku.players.delete(guildId)
            })

            player.on('end', async (data: any) => {
                if (data?.reason === 'replaced') return

                const q: GuildQueue | undefined = client.queues.get(guildId)
                if (!q) return
                if (q.collector) q.collector.stop()
                if (q.message) await q.message.edit({ components: [] }).catch(() => {})

                // Gestion du mode boucle
                if (q.loop === 'track' && data?.reason !== 'stopped' && q.tracks.length > 0) {
                    const current = q.tracks[0]
                    await player.playTrack({ track: { encoded: current.trackData.encoded } })
                    await this.sendNewCard(client, guildId, current.trackData, current.requester)
                    return
                }

                const finished = q.tracks.shift()
                if (q.loop === 'queue' && finished) {
                    q.tracks.push(finished)
                }

                if (q.tracks.length > 0) {
                    const next = q.tracks[0]
                    q.paused = false
                    await player.playTrack({ track: { encoded: next.trackData.encoded } })
                    await this.sendNewCard(client, guildId, next.trackData, next.requester)
                } else {
                    if (idleTimers.has(guildId)) clearTimeout(idleTimers.get(guildId))
                    const timeout = setTimeout(async () => {
                        idleTimers.delete(guildId)
                        client.queues.delete(guildId)
                        await shoukaku.leaveVoiceChannel(guildId).catch(() => {})
                    }, 60000)
                    idleTimers.set(guildId, timeout)
                }
            })

            await player.playTrack({ track: { encoded: tracks[0].encoded } })
            await this.sendNewCard(client, guildId, tracks[0], interaction.user, interaction)

            if (playlistName && tracks.length > 1) {
                await interaction.followUp(
                    `✅ Playlist **${playlistName}** chargée (**${tracks.length}** pistes) par <@${interaction.user.id}> !`
                )
            }
        } catch (e) {
            console.error('[play] Erreur :', e)
            shoukaku.players.delete(guildId)
            client.queues.delete(guildId)
            return interaction.editReply('❌ Erreur de connexion. Discord a bloqué la session, réessaie.')
        }
    },

    async sendNewCard(client: any, guildId: string, track: any, requester: any, interaction?: any) {
        const queue: GuildQueue | undefined = client.queues.get(guildId)
        if (!queue) return

        const { embed, row } = generateCardData(client, guildId, track, requester)

        let msg
        if (interaction && (interaction.deferred || interaction.replied)) {
            msg = await interaction.editReply({ embeds: [embed], components: [row] })
        } else {
            msg = await queue.channel.send({ embeds: [embed], components: [row] })
        }

        if (queue.collector) queue.collector.stop()
        queue.message = msg

        const collectorTimeout = Math.max((track.info.length || 300000) + 120000, 300000)
        const collector = msg.createMessageComponentCollector({
            componentType: ComponentType.Button,
            time: collectorTimeout
        })
        queue.collector = collector

        collector.on('collect', async (i: any) => {
            const voiceError = checkSameVoiceChannel(i)
            if (voiceError) {
                return i.reply({ content: voiceError, flags: [MessageFlags.Ephemeral] })
            }

            const player = client.shoukaku.players.get(guildId)
            const q: GuildQueue | undefined = client.queues.get(guildId)

            if (i.customId === 'btn_pause') {
                if (!player || !q) {
                    return i.reply({ content: '❌ Rien ne tourne.', flags: [MessageFlags.Ephemeral] })
                }
                q.paused = !q.paused
                await player.setPaused(q.paused)
                const current = q.tracks[0]
                if (current) {
                    const updated = generateCardData(client, guildId, current.trackData, current.requester)
                    return i.update({ embeds: [updated.embed], components: [updated.row] })
                }
                return i.deferUpdate()
            }

            if (i.customId === 'btn_loop') {
                if (!q) {
                    return i.reply({ content: '❌ Rien ne tourne.', flags: [MessageFlags.Ephemeral] })
                }
                q.loop = nextLoopMode(q.loop)
                const current = q.tracks[0]
                if (current) {
                    const updated = generateCardData(client, guildId, current.trackData, current.requester)
                    await i.update({ embeds: [updated.embed], components: [updated.row] })
                    return i.followUp({
                        content: `🔁 Mode boucle : **${loopLabel(q.loop)}** (par <@${i.user.id}>)`,
                        flags: [MessageFlags.Ephemeral]
                    })
                }
                return i.deferUpdate()
            }

            const skipCmd = client.commands.get('skip')
            const stopCmd = client.commands.get('stop')
            if (i.customId === 'btn_skip' && skipCmd) await skipCmd.execute(i)
            else if (i.customId === 'btn_stop' && stopCmd) await stopCmd.execute(i)
        })

        collector.on('end', () => {
            if (queue.collector === collector) queue.collector = null
        })
    }
}
