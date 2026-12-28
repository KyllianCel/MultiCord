import {
    ChatInputCommandInteraction,
    EmbedBuilder,
    SlashCommandBuilder
} from 'discord.js'
import ApplicationCommand from '../../templates/ApplicationCommand.js'

function formatUptime(seconds: number): string {
    const d = Math.floor(seconds / 86400)
    const h = Math.floor((seconds % 86400) / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = Math.floor(seconds % 60)
    const parts: string[] = []
    if (d > 0) parts.push(`${d}j`)
    if (h > 0 || d > 0) parts.push(`${h}h`)
    if (m > 0 || h > 0 || d > 0) parts.push(`${m}m`)
    parts.push(`${s}s`)
    return parts.join(' ')
}

export default new ApplicationCommand({
    data: new SlashCommandBuilder()
        .setName('ping')
        .setDescription("Affiche la latence, l'état Lavalink et l'uptime du bot"),
    async execute(interaction: ChatInputCommandInteraction): Promise<void> {
        const client = interaction.client as any
        const botLatency = Math.max(0, Date.now() - interaction.createdTimestamp)
        const wsPing = Math.round(client.ws.ping)
        const memMb = Math.round(process.memoryUsage().rss / 1024 / 1024)
        const uptime = formatUptime(process.uptime())

        const node = client.shoukaku?.nodes?.get('LocalNode') || [...(client.shoukaku?.nodes?.values() || [])][0]
        const lavalinkStatus = node && node.state === 1 ? '🟢 Connecté' : '🔴 Déconnecté'
        const activePlayers = client.shoukaku?.players?.size ?? 0

        const embed = new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle('🏓 État de MultiCord')
            .addFields(
                { name: 'Latence Bot', value: `\`${botLatency} ms\``, inline: true },
                { name: 'API Discord', value: `\`${wsPing} ms\``, inline: true },
                { name: 'Lavalink', value: `${lavalinkStatus} (\`${activePlayers} actif(s)\`)`, inline: true },
                { name: 'Uptime', value: `\`${uptime}\``, inline: true },
                { name: 'Mémoire', value: `\`${memMb} Mo\``, inline: true }
            )
            .setTimestamp()

        await interaction.reply({ embeds: [embed] })
    }
})
