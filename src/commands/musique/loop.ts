import {
    ChatInputCommandInteraction,
    SlashCommandBuilder,
    MessageFlags,
    InteractionContextType
} from 'discord.js'
import {
    GuildQueue,
    LoopMode,
    checkSameVoiceChannel,
    loopLabel,
    refreshNowPlayingCard
} from '../../utils/music.js'

export default {
    data: new SlashCommandBuilder()
        .setName('loop')
        .setDescription('Active ou désactive la lecture en boucle')
        .addStringOption(option =>
            option
                .setName('mode')
                .setDescription('Mode de répétition')
                .setRequired(true)
                .addChoices(
                    { name: 'Désactivé', value: 'off' },
                    { name: 'Piste actuelle', value: 'track' },
                    { name: "Toute la file d'attente", value: 'queue' }
                )
        )
        .setContexts(InteractionContextType.Guild),

    async execute(interaction: ChatInputCommandInteraction) {
        const client = interaction.client as any
        const guildId = interaction.guildId!
        const player = client.shoukaku.players.get(guildId)
        const queue: GuildQueue | undefined = client.queues.get(guildId)

        if (!player || !queue || queue.tracks.length === 0) {
            return interaction.reply({
                content: '❌ Rien ne tourne actuellement.',
                flags: [MessageFlags.Ephemeral]
            })
        }

        const voiceError = checkSameVoiceChannel(interaction)
        if (voiceError) {
            return interaction.reply({ content: voiceError, flags: [MessageFlags.Ephemeral] })
        }

        const mode = interaction.options.getString('mode', true) as LoopMode
        queue.loop = mode
        await refreshNowPlayingCard(client, guildId)

        return interaction.reply(
            `🔁 Mode boucle défini sur **${loopLabel(mode)}** par <@${interaction.user.id}>.`
        )
    }
}
