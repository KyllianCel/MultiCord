import {
    ChatInputCommandInteraction,
    SlashCommandBuilder,
    EmbedBuilder,
    MessageFlags,
    InteractionContextType
} from 'discord.js'
import { GuildQueue, buildProgressBar, loopLabel } from '../../utils/music.js'

export default {
    data: new SlashCommandBuilder()
        .setName('nowplaying')
        .setDescription('Affiche la musique en cours avec sa barre de progression')
        .setContexts(InteractionContextType.Guild),

    async execute(interaction: ChatInputCommandInteraction) {
        const client = interaction.client as any
        const guildId = interaction.guildId!
        const player = client.shoukaku.players.get(guildId)
        const queue: GuildQueue | undefined = client.queues.get(guildId)

        if (!player || !queue || queue.tracks.length === 0) {
            return interaction.reply({
                content: '❌ Aucune musique en cours de lecture.',
                flags: [MessageFlags.Ephemeral]
            })
        }

        const current = queue.tracks[0]
        const info = current.trackData.info
        const bar = info.isStream
            ? '🔴 LIVE'
            : buildProgressBar(player.position || 0, info.length || 0)

        const embed = new EmbedBuilder()
            .setTitle(queue.paused ? '⏸️ En pause' : '🎶 En cours de lecture')
            .setDescription(`**[${info.title}](${info.uri})**\n${info.author}\n\n${bar}`)
            .setThumbnail(info.artworkUrl || null)
            .addFields(
                { name: 'Volume', value: `\`${queue.volume}%\``, inline: true },
                { name: 'Boucle', value: `\`${loopLabel(queue.loop)}\``, inline: true },
                { name: 'File', value: `\`${queue.tracks.length - 1} à suivre\``, inline: true },
                { name: 'Demandé par', value: `<@${current.requester.id}>`, inline: true }
            )
            .setColor(queue.paused ? '#faa61a' : '#2b2d31')
            .setTimestamp()

        return interaction.reply({ embeds: [embed] })
    }
}
