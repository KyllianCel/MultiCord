import {
    ChatInputCommandInteraction, SlashCommandBuilder, AutocompleteInteraction,
    EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType,
    MessageFlags, InteractionContextType, GuildMember
} from 'discord.js';

export default {
    data: new SlashCommandBuilder()
        .setName('play')
        .setDescription('Joue une musique')
        .addStringOption(option =>
            option.setName('recherche')
                .setDescription('Titre ou URL Deezer')
                .setRequired(true)
                .setAutocomplete(true))
        .setContexts(InteractionContextType.Guild),

    async autocomplete(interaction: AutocompleteInteraction) {
        const client = interaction.client as any;
        const shoukaku = client.shoukaku;
        const focusedValue = interaction.options.getFocused();
        if (!focusedValue || focusedValue.length < 3 || focusedValue.startsWith('http')) return interaction.respond([]);

        try {
            const node = shoukaku.nodes.get('LocalNode') || [...shoukaku.nodes.values()][0];
            if (!node) return interaction.respond([]);

            const extractTracks = (res: any): any[] => {
                if (!res || res.loadType === 'error' || res.loadType === 'empty' || !res.data) return [];
                const raw = Array.isArray(res.data) ? res.data : (res.data as any).tracks || [];
                return raw.filter((track: any) => track?.info && !track.info.identifier.includes('preview') && track.info.length > 31000);
            };

            const filteredResults = extractTracks(await node.rest.resolve(`dzsearch:${focusedValue}`).catch(() => null)).slice(0, 10);

            return interaction.respond(
                filteredResults.map((track: any) => ({
                    name: `${track.info.title} - ${track.info.author}`.slice(0, 100),
                    value: (track.info.uri || track.info.identifier).slice(0, 100)
                }))
            );
        } catch (e) {
            return interaction.respond([]);
        }
    },

    async execute(interaction: ChatInputCommandInteraction) {
        const client = interaction.client as any;
        const shoukaku = client.shoukaku;
        const query = interaction.options.getString('recherche', true);
        const voiceChannel = (interaction.member as any).voice.channel;
        const guildId = interaction.guildId!;

        const idleTimers: Map<string, NodeJS.Timeout> = client.idleTimers;

        if (!voiceChannel) return interaction.reply({ content: "❌ Tu dois être en vocal !", flags: [MessageFlags.Ephemeral] });

        const botInVoice = interaction.guild?.members.me?.voice.channelId;
        if (botInVoice && voiceChannel.id !== botInVoice) {
            return interaction.reply({
                content: "❌ Tu dois être dans le même salon vocal que le bot !",
                flags: [MessageFlags.Ephemeral]
            });
        }

        // Annulation du timer d'inactivité si une commande est tapée
        if (idleTimers.has(guildId)) {
            clearTimeout(idleTimers.get(guildId));
            idleTimers.delete(guildId);
        }

        const node = shoukaku.nodes.get('LocalNode') || [...shoukaku.nodes.values()][0];
        if (!node) return interaction.reply({ content: "❌ Serveur musical indisponible.", flags: [MessageFlags.Ephemeral] });

        let queue = client.queues.get(guildId);
        let player = shoukaku.players.get(guildId);

        const getTrack = async (q: string) => {
            const validate = (res: any) => {
                if (!res || res.loadType === 'error' || res.loadType === 'empty' || !res.data) return null;
                const data = res.data;
                if (Array.isArray(data)) {
                    return data.find((t: any) => t?.info && !t.info.identifier.includes('preview') && t.info.length > 31000) || null;
                }
                if (Array.isArray(data.tracks)) {
                    return data.tracks.find((t: any) => t?.info && !t.info.identifier.includes('preview') && t.info.length > 31000) || null;
                }
                return (data.info && !data.info.identifier.includes('preview') && data.info.length > 31000) ? data : null;
            };

            const isUrl = q.startsWith('http');
            const res = await node.rest.resolve(isUrl ? q : `dzsearch:${q}`).catch(() => null);
            let track = validate(res);

            if (!track && !isUrl) {
                const scRes = await node.rest.resolve(`scsearch:${q}`).catch(() => null);
                track = validate(scRes);
            }
            return track;
        };

        // Le bot est déjà dans le salon
        if (player && queue && botInVoice) {
            await interaction.deferReply();
            
            const track = await getTrack(query);
            if (!track) return interaction.editReply("❌ Musique premium/preview bloquée.");

            queue.tracks.push({ trackData: track, requester: interaction.user });

            // Si c'est la seule musique, on lance la lecture immédiatement
            if (queue.tracks.length === 1) {
                await player.playTrack({ track: { encoded: track.encoded } });
                return this.sendNewCard(client, guildId, track, interaction.user, interaction);
            }

            // Sinon, on met à jour la carte actuelle si elle existe
            if (queue.message) {
                const current = queue.tracks[0];
                const { embed, row } = this.generateCardData(client, guildId, current.trackData, current.requester);
                await queue.message.edit({ embeds: [embed], components: [row] }).catch(() => {});
            }
            
            return interaction.editReply(`✅ **${track.info.title}** ajouté à la file par <@${interaction.user.id}> !`);
        }

        // Première connexion ou bot déconnecté
        await interaction.deferReply();

        try {
            await shoukaku.leaveVoiceChannel(guildId).catch(() => {});
            shoukaku.players.delete(guildId);
            client.queues.delete(guildId);

            const track = await getTrack(query);
            if (!track) return interaction.editReply("❌ Impossible de trouver une version complète.");

            queue = { tracks: [{ trackData: track, requester: interaction.user }], channel: interaction.channel, message: null };
            client.queues.set(guildId, queue);

            player = await shoukaku.joinVoiceChannel({
                guildId: guildId, channelId: voiceChannel.id, shardId: 0, deaf: true
            });

            player.on('exception', (err: any) => {
                console.error('[play] Erreur lecture Lavalink :', err);
            });

            player.on('closed', () => {
                const q = client.queues.get(guildId);
                if (q?.collector) q.collector.stop();
                if (q && q.message) q.message.edit({ components: [] }).catch(() => {});
                if (idleTimers.has(guildId)) {
                    clearTimeout(idleTimers.get(guildId));
                    idleTimers.delete(guildId);
                }
                client.queues.delete(guildId);
                shoukaku.players.delete(guildId);
            });

            player.on('end', async () => {
                const q = client.queues.get(guildId);
                if (!q) return;
                if (q.collector) q.collector.stop();
                if (q.message) await q.message.edit({ components: [] }).catch(() => {});
                q.tracks.shift();
                if (q.tracks.length > 0) {
                    const next = q.tracks[0];
                    await player.playTrack({ track: { encoded: next.trackData.encoded } });
                    this.sendNewCard(client, guildId, next.trackData, next.requester);
                } else {
                    // Timer d'inactivité avant de partir
                    if (idleTimers.has(guildId)) clearTimeout(idleTimers.get(guildId));
                    const timeout = setTimeout(async () => {
                        idleTimers.delete(guildId);
                        client.queues.delete(guildId);
                        await shoukaku.leaveVoiceChannel(guildId).catch(() => {});
                    }, 60000);
                    idleTimers.set(guildId, timeout);
                }
            });

            await player.playTrack({ track: { encoded: track.encoded } });
            this.sendNewCard(client, guildId, track, interaction.user, interaction);

        } catch (e) {
            console.error('[play] Erreur :', e);
            shoukaku.players.delete(guildId);
            client.queues.delete(guildId);
            return interaction.editReply("❌ Erreur de connexion. Discord a bloqué la session, réessaie.");
        }
    },

    // CARD
    generateCardData(client: any, guildId: string, track: any, requester: any) {
        const queue = client.queues.get(guildId);
        const guild = client.guilds.cache.get(guildId);
        const duration = `${Math.floor(track.info.length / 60000)}:${String(Math.floor((track.info.length % 60000) / 1000)).padStart(2, '0')}`;

        const queueSize = queue && queue.tracks.length > 0 ? queue.tracks.length - 1 : 0;

        const embed = new EmbedBuilder()
            .setAuthor({ name: guild?.name || 'Musique', iconURL: guild?.iconURL() || client.user.displayAvatarURL() })
            .setTitle('Now Playing')
            .setDescription(`**${track.info.title} — ${track.info.author}**`)
            .setThumbnail(track.info.artworkUrl || null)
            .addFields(
                { name: 'Duration', value: `\`${duration}\``, inline: true },
                { name: 'Queue', value: `\`${Math.max(0, queueSize)}\``, inline: true },
                { name: 'Requester', value: `<@${requester.id}>` }
            )
            .setColor('#2b2d31');

        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder().setCustomId('btn_skip').setLabel('Skip').setEmoji('⏭️').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId('btn_stop').setLabel('Stop').setEmoji('⏹️').setStyle(ButtonStyle.Danger)
        );

        return { embed, row };
    },

    async sendNewCard(client: any, guildId: string, track: any, requester: any, interaction?: any) {
        const queue = client.queues.get(guildId);
        const { embed, row } = this.generateCardData(client, guildId, track, requester);

        let msg;
        if (interaction && (interaction.deferred || interaction.replied)) {
            msg = await interaction.editReply({ embeds: [embed], components: [row] });
        } else {
            msg = await queue.channel.send({ embeds: [embed], components: [row] });
        }

        if (queue.collector) queue.collector.stop();
        queue.message = msg;

        const collectorTimeout = Math.max((track.info.length || 300000) + 120000, 300000);
        const collector = msg.createMessageComponentCollector({
            componentType: ComponentType.Button,
            time: collectorTimeout
        });
        queue.collector = collector;

        collector.on('collect', async (i: any) => {
            const member = i.member as GuildMember | null;
            const userChannelId = member?.voice?.channelId;
            const botChannelId = i.guild?.members.me?.voice?.channelId;
            if (!userChannelId || (botChannelId && userChannelId !== botChannelId)) {
                return i.reply({
                    content: "❌ Tu dois être dans le même salon vocal que le bot !",
                    flags: [MessageFlags.Ephemeral]
                });
            }

            const skipCmd = client.commands.get('skip');
            const stopCmd = client.commands.get('stop');
            if (i.customId === 'btn_skip' && skipCmd) await skipCmd.execute(i);
            else if (i.customId === 'btn_stop' && stopCmd) await stopCmd.execute(i);
        });

        collector.on('end', () => {
            if (queue.collector === collector) queue.collector = null;
        });
    }
};