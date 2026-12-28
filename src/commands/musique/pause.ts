import {
    ChatInputCommandInteraction,
    SlashCommandBuilder,
    MessageFlags,
    InteractionContextType
} from 'discord.js'
import { GuildQueue, checkSameVoiceChannel, refreshNowPlayingCard } from '../../utils/music.js'

export default {
    data: new SlashCommandBuilder()
        .setName('pause')
        .setDescription('Met la musique en pause')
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

        if (queue.paused) {
            return interaction.reply({
                content: '⏸️ La musique est déjà en pause.',
                flags: [MessageFlags.Ephemeral]
            })
        }

        queue.paused = true
        await player.setPaused(true)
        await refreshNowPlayingCard(client, guildId)

        return interaction.reply(`⏸️ Musique mise en pause par <@${interaction.user.id}>.`)
    }
}
