import {
    ChatInputCommandInteraction,
    SlashCommandBuilder,
    MessageFlags,
    InteractionContextType
} from 'discord.js'
import { GuildQueue, checkSameVoiceChannel, refreshNowPlayingCard } from '../../utils/music.js'

export default {
    data: new SlashCommandBuilder()
        .setName('remove')
        .setDescription("Retire une musique spécifique de la file d'attente")
        .addIntegerOption(option =>
            option
                .setName('position')
                .setDescription('Numéro de la piste à retirer (voir /queue)')
                .setRequired(true)
                .setMinValue(1)
        )
        .setContexts(InteractionContextType.Guild),

    async execute(interaction: ChatInputCommandInteraction) {
        const client = interaction.client as any
        const guildId = interaction.guildId!
        const queue: GuildQueue | undefined = client.queues.get(guildId)

        if (!queue || queue.tracks.length <= 1) {
            return interaction.reply({
                content: "❌ Il n'y a aucune piste à venir dans la file.",
                flags: [MessageFlags.Ephemeral]
            })
        }

        const voiceError = checkSameVoiceChannel(interaction)
        if (voiceError) {
            return interaction.reply({ content: voiceError, flags: [MessageFlags.Ephemeral] })
        }

        const position = interaction.options.getInteger('position', true)
        if (position >= queue.tracks.length) {
            return interaction.reply({
                content: `❌ Position invalide. Choisis un numéro entre **1** et **${queue.tracks.length - 1}**.`,
                flags: [MessageFlags.Ephemeral]
            })
        }

        const [removed] = queue.tracks.splice(position, 1)
        await refreshNowPlayingCard(client, guildId)

        return interaction.reply(
            `🗑️ **${removed.trackData.info.title}** (position #${position}) retiré de la file par <@${interaction.user.id}>.`
        )
    }
}
