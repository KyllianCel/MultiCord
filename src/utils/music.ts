import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    GuildMember
} from 'discord.js'

export type LoopMode = 'off' | 'track' | 'queue'

export interface QueueTrack {
    trackData: any
    requester: { id: string; tag?: string }
}

export interface GuildQueue {
    tracks: QueueTrack[]
    channel: any
    message: any
    collector: any
    loop: LoopMode
    volume: number
    paused: boolean
}

export function checkSameVoiceChannel(interaction: any): string | null {
    const member = interaction.member as GuildMember | null
    const userChannelId = member?.voice?.channelId
    const botChannelId = interaction.guild?.members.me?.voice?.channelId

    if (!userChannelId) {
        return '❌ Tu dois être dans un salon vocal !'
    }
    if (botChannelId && userChannelId !== botChannelId) {
        return '❌ Tu dois être dans le même salon vocal que le bot !'
    }
    return null
}

export function formatDuration(ms: number): string {
    if (!ms || !Number.isFinite(ms) || ms <= 0) return '0:00'
    const totalSeconds = Math.floor(ms / 1000)
    const hours = Math.floor(totalSeconds / 3600)
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60
    if (hours > 0) {
        return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    }
    return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function buildProgressBar(positionMs: number, durationMs: number, size = 14): string {
    if (!durationMs || durationMs <= 0) return '🔴 LIVE'
    const clampedPos = Math.max(0, Math.min(positionMs, durationMs))
    const progress = Math.round((clampedPos / durationMs) * size)
    const before = '▬'.repeat(Math.max(0, progress))
    const after = '▬'.repeat(Math.max(0, size - progress))
    return `\`${formatDuration(clampedPos)}\` ${before}🔘${after} \`${formatDuration(durationMs)}\``
}

export function loopLabel(mode: LoopMode): string {
    if (mode === 'track') return '🔂 Piste'
    if (mode === 'queue') return '🔁 File'
    return 'Off'
}

export function nextLoopMode(mode: LoopMode): LoopMode {
    if (mode === 'off') return 'track'
    if (mode === 'track') return 'queue'
    return 'off'
}

export function generateCardData(client: any, guildId: string, track: any, requester: any) {
    const queue: GuildQueue | undefined = client.queues.get(guildId)
    const guild = client.guilds.cache.get(guildId)
    const duration = track.info.isStream ? '🔴 LIVE' : formatDuration(track.info.length)
    const queueSize = queue && queue.tracks.length > 0 ? queue.tracks.length - 1 : 0
    const volume = queue?.volume ?? 100
    const loop = queue?.loop ?? 'off'
    const paused = queue?.paused ?? false

    const embed = new EmbedBuilder()
        .setAuthor({
            name: guild?.name || 'Musique',
            iconURL: guild?.iconURL() || client.user.displayAvatarURL()
        })
        .setTitle(paused ? '⏸️ En pause' : '🎶 En lecture')
        .setDescription(`**[${track.info.title}](${track.info.uri})**\n${track.info.author}`)
        .setThumbnail(track.info.artworkUrl || null)
        .addFields(
            { name: 'Durée', value: `\`${duration}\``, inline: true },
            { name: 'File', value: `\`${Math.max(0, queueSize)}\``, inline: true },
            { name: 'Volume', value: `\`${volume}%\``, inline: true },
            { name: 'Boucle', value: `\`${loopLabel(loop)}\``, inline: true },
            { name: 'Demandé par', value: `<@${requester.id}>`, inline: true }
        )
        .setColor(paused ? '#faa61a' : '#2b2d31')

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
            .setCustomId('btn_pause')
            .setLabel(paused ? 'Reprendre' : 'Pause')
            .setEmoji(paused ? '▶️' : '⏸️')
            .setStyle(paused ? ButtonStyle.Success : ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId('btn_skip')
            .setLabel('Skip')
            .setEmoji('⏭️')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId('btn_loop')
            .setLabel(`Loop: ${loopLabel(loop)}`)
            .setEmoji('🔁')
            .setStyle(loop === 'off' ? ButtonStyle.Secondary : ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId('btn_stop')
            .setLabel('Stop')
            .setEmoji('⏹️')
            .setStyle(ButtonStyle.Danger)
    )

    return { embed, row }
}

export async function refreshNowPlayingCard(client: any, guildId: string): Promise<void> {
    const queue: GuildQueue | undefined = client.queues.get(guildId)
    if (!queue || !queue.message || queue.tracks.length === 0) return
    const current = queue.tracks[0]
    const { embed, row } = generateCardData(client, guildId, current.trackData, current.requester)
    await queue.message.edit({ embeds: [embed], components: [row] }).catch(() => {})
}
