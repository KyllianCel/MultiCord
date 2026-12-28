import {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
    ChatInputCommandInteraction,
    GuildMember,
    InteractionContextType,
    MessageFlags
} from 'discord.js'
import { checkModerationHierarchy, sendModLog } from '../../utils/moderation.js'

export default {
    data: new SlashCommandBuilder()
        .setName('unmute')
        .setDescription("Retire la mise en sourdine (timeout) d'un membre")
        .addUserOption(option =>
            option
                .setName('cible')
                .setDescription('Le membre à réactiver')
                .setRequired(true)
        )
        .addStringOption(option =>
            option.setName('raison').setDescription('Raison du unmute')
        )
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .setContexts(InteractionContextType.Guild),

    async execute(interaction: ChatInputCommandInteraction) {
        const target = interaction.options.getMember('cible') as GuildMember | null
        const reason = interaction.options.getString('raison') ?? 'Aucune raison fournie'

        if (!target) {
            return interaction.reply({
                content: '❌ Utilisateur introuvable sur ce serveur.',
                flags: [MessageFlags.Ephemeral]
            })
        }

        const hierarchyError = checkModerationHierarchy(interaction, target)
        if (hierarchyError) {
            return interaction.reply({
                content: hierarchyError,
                flags: [MessageFlags.Ephemeral]
            })
        }

        if (!target.moderatable) {
            return interaction.reply({
                content: '❌ Je ne peux pas modifier la sourdine de ce membre.',
                flags: [MessageFlags.Ephemeral]
            })
        }

        if (!target.isCommunicationDisabled()) {
            return interaction.reply({
                content: `ℹ️ **${target.user.tag}** n'est pas actuellement en sourdine.`,
                flags: [MessageFlags.Ephemeral]
            })
        }

        await target.timeout(null, reason)

        try {
            await target.send(
                `🔊 Ta mise en sourdine sur **${interaction.guild?.name}** a été levée.\n**Raison :** ${reason}`
            )
        } catch {
            // DMs fermés
        }

        const embed = new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle('🔊 Sourdine levée')
            .addFields(
                { name: 'Utilisateur', value: `${target.user.tag}`, inline: true },
                { name: 'Modérateur', value: `${interaction.user.tag}`, inline: true },
                { name: 'Raison', value: reason }
            )
            .setTimestamp()

        await sendModLog(interaction.guild, embed)

        return interaction.reply({ embeds: [embed] })
    }
}
