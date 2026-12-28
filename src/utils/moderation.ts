import {
    ChatInputCommandInteraction,
    EmbedBuilder,
    Guild,
    GuildMember
} from 'discord.js'
import prisma from '../database.js'

/**
 * Vérifie que le modérateur a le droit hiérarchique de sanctionner la cible.
 * Retourne un message d'erreur en cas de refus, ou null si l'action est autorisée.
 */
export function checkModerationHierarchy(
    interaction: ChatInputCommandInteraction,
    target: GuildMember
): string | null {
    const guild = interaction.guild
    if (!guild) return 'Cette commande ne peut être utilisée que sur un serveur.'

    if (target.id === interaction.user.id) {
        return '❌ Vous ne pouvez pas vous sanctionner vous-même.'
    }

    if (target.id === interaction.client.user?.id) {
        return '❌ Vous ne pouvez pas appliquer cette sanction au bot.'
    }

    if (target.id === guild.ownerId) {
        return '❌ Vous ne pouvez pas sanctionner le propriétaire du serveur.'
    }

    const executor = interaction.member as GuildMember | null
    if (
        executor &&
        executor.id !== guild.ownerId &&
        target.roles.highest.position >= executor.roles.highest.position
    ) {
        return '❌ Vous ne pouvez pas sanctionner un membre ayant un rôle égal ou supérieur au vôtre.'
    }

    return null
}

/**
 * Envoie un embed dans le salon de logs configuré (sans jamais faire crasher la commande).
 */
export async function sendModLog(
    guild: Guild | null,
    embed: EmbedBuilder
): Promise<void> {
    if (!guild) return

    try {
        const config = await prisma.guildConfig.findUnique({
            where: { guildId: guild.id }
        })
        if (!config?.logChannelId) return

        const logChannel =
            guild.channels.cache.get(config.logChannelId) ??
            (await guild.channels.fetch(config.logChannelId).catch(() => null))

        if (logChannel?.isTextBased()) {
            await logChannel.send({ embeds: [embed] }).catch(() => {})
        }
    } catch (error) {
        console.error('[modLog] Erreur envoi log :', error)
    }
}
