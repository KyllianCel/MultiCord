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
        .setName('ban')
        .setDescription('Bannir un membre du serveur')
        .addUserOption((option) =>
            option
                .setName('cible')
                .setDescription('Le membre à bannir')
                .setRequired(true)
        )
        .addStringOption((option) =>
            option.setName('raison').setDescription('La raison du bannissement')
        )
        .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
        .setContexts(InteractionContextType.Guild),

    async execute(interaction: ChatInputCommandInteraction) {
        const target = interaction.options.getMember('cible') as GuildMember | null
        const reason =
            interaction.options.getString('raison') ?? 'Aucune raison fournie'

        // Vérifications de base
        if (!target) {
            return interaction.reply({
                content: 'Utilisateur introuvable sur ce serveur.',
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

        if (!target.bannable) {
            return interaction.reply({
                content:
                    'Je ne peux pas bannir ce membre. Mon rôle est probablement trop bas.',
                flags: [MessageFlags.Ephemeral]
            })
        }

        // Envoi du message privé (DM) avant le bannissement
        try {
            await target.send(
                `⚠️ Tu as été banni du serveur **${interaction.guild?.name}**.\n**Raison :** ${reason}`
            )
        } catch {
            // Si les DMs sont fermés, on log l'erreur en console mais on continue
            console.log(`Impossible d'envoyer un DM à ${target.user.tag}.`)
        }

        // Exécution du bannissement
        await target.ban({ reason })

        // Création de l'Embed (Déclaration AVANT les logs)
        const embed = new EmbedBuilder()
            .setColor(0xff0000)
            .setTitle('🔨 Membre banni')
            .addFields(
                {
                    name: 'Utilisateur',
                    value: `${target.user.tag}`,
                    inline: true
                },
                {
                    name: 'Modérateur',
                    value: `${interaction.user.tag}`,
                    inline: true
                },
                { name: 'Raison', value: reason }
            )
            .setTimestamp()

        // Envoi des logs
        await sendModLog(interaction.guild, embed)

        // Réponse à l'interaction
        return interaction.reply({ embeds: [embed] })
    }
}
