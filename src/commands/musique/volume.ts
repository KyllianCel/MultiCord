import {
    ChatInputCommandInteraction,
    SlashCommandBuilder,
    MessageFlags,
    InteractionContextType
} from 'discord.js'
import { GuildQueue, checkSameVoiceChannel, refreshNowPlayingCard } from '../../utils/music.js'

export default {
    data: new SlashCommandBuilder()
        .setName('volume')
        .setDescription('Règle le volume de la musique (1 à 150 %)')
        .addIntegerOption(option =>
            option
                .setName('pourcentage')
                .setDescription('Niveau de volume souhaité (1-150)')
                .setRequired(true)
                .setMinValue(1)
                .setMaxValue(150)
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

        const volume = interaction.options.getInteger('pourcentage', true)
        queue.volume = volume
        await player.setGlobalVolume(volume)
        await refreshNowPlayingCard(client, guildId)

        const icon = volume <= 30 ? '🔈' : volume <= 80 ? '🔉' : '🔊'
        return interaction.reply(`${icon} Volume réglé sur **${volume}%** par <@${interaction.user.id}>.`)
    }
}
