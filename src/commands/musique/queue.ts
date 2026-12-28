import {
    ChatInputCommandInteraction,
    SlashCommandBuilder,
    EmbedBuilder,
    MessageFlags,
    InteractionContextType
} from 'discord.js'
import { GuildQueue, formatDuration, loopLabel } from '../../utils/music.js'

export default {
    data: new SlashCommandBuilder()
        .setName('queue')
        .setDescription('Affiche la liste des musiques à venir')
        .setContexts(InteractionContextType.Guild),

    async execute(interaction: ChatInputCommandInteraction) {
        const client = interaction.client as any
        const queue: GuildQueue | undefined = client.queues.get(interaction.guildId)

        if (!queue || queue.tracks.length === 0) {
            return interaction.reply({
                content: "❌ La file d'attente est vide.",
                flags: [MessageFlags.Ephemeral]
            })
        }

        const nowPlaying = queue.tracks[0]
        const upcoming = queue.tracks.slice(1, 11)
        const totalDurationMs = queue.tracks.reduce(
            (acc, t) => acc + (t.trackData.info.isStream ? 0 : t.trackData.info.length || 0),
            0
        )

        const embed = new EmbedBuilder()
            .setTitle(`🎶 File d'attente - ${interaction.guild?.name}`)
            .setColor(queue.paused ? '#faa61a' : '#2b2d31')
            .addFields({
                name: queue.paused ? '⏸️ En pause' : '🎵 En train de jouer',
                value: `**[${nowPlaying.trackData.info.title}](${nowPlaying.trackData.info.uri})** (\`${formatDuration(nowPlaying.trackData.info.length)}\`)\nDemandé par : <@${nowPlaying.requester.id}>`
            })

        if (upcoming.length > 0) {
            const list = upcoming
                .map(
                    (t, i) =>
                        `**${i + 1}.** [${t.trackData.info.title}](${t.trackData.info.uri}) (\`${formatDuration(t.trackData.info.length)}\`) — <@${t.requester.id}>`
                )
                .join('\n')

            embed.addFields({
                name: `⏭️ À suivre (${queue.tracks.length - 1})`,
                value: list.slice(0, 1024)
            })
        }

        embed.setFooter({
            text: `${queue.tracks.length} piste(s) • Durée totale : ${formatDuration(totalDurationMs)} • Boucle : ${loopLabel(queue.loop)} • Volume : ${queue.volume}%`
        })

        return interaction.reply({ embeds: [embed] })
    }
}
