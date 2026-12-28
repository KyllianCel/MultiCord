import {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
    ChatInputCommandInteraction,
    GuildMember,
    InteractionContextType,
    MessageFlags
} from 'discord.js'
import prisma from '../../database.js'
import { checkModerationHierarchy, sendModLog } from '../../utils/moderation.js'

export default {
    data: new SlashCommandBuilder()
        .setName('warn')
        .setDescription("Avertir un membre et enregistrer l'infraction")
        .addUserOption((option) =>
            option
                .setName('cible')
                .setDescription('Le membre à avertir')
                .setRequired(true)
        )
        .addStringOption((option) =>
            option
                .setName('raison')
                .setDescription("La raison de l'avertissement")
                .setRequired(true)
        )
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .setContexts(InteractionContextType.Guild),

    async execute(interaction: ChatInputCommandInteraction) {
        const target = interaction.options.getUser('cible')!
        const targetMember = interaction.options.getMember('cible') as GuildMember | null
        const reason = interaction.options.getString('raison')!
        const guildId = interaction.guildId!

        if (targetMember) {
            const hierarchyError = checkModerationHierarchy(interaction, targetMember)
            if (hierarchyError) {
                return interaction.reply({
                    content: hierarchyError,
                    flags: [MessageFlags.Ephemeral]
                })
            }
        } else if (target.id === interaction.user.id || target.id === interaction.client.user?.id) {
            return interaction.reply({
                content: '❌ Action impossible sur cet utilisateur.',
                flags: [MessageFlags.Ephemeral]
            })
        }

        try {
            // Enregistrement Base de données
            await prisma.warn.create({
                data: {
                    userId: target.id,
                    guildId: guildId,
                    reason: reason,
                    moderatorId: interaction.user.id
                }
            })

            const embed = new EmbedBuilder()
                .setColor(0xffff00)
                .setTitle('⚠️ Avertissement enregistré')
                .addFields(
                    { name: 'Utilisateur', value: target.tag, inline: true },
                    {
                        name: 'Modérateur',
                        value: interaction.user.tag,
                        inline: true
                    },
                    { name: 'Raison', value: reason }
                )
                .setTimestamp()

            // Logs
            await sendModLog(interaction.guild, embed)

            // Message Privé 
            try {
                await target.send(
                    `⚠️ Tu as reçu un warn sur **${interaction.guild?.name}** pour : ${reason}`
                )
            } catch {
                console.log('DMs fermés.')
            }

            // Réponse à l'interaction
            return interaction.reply({ embeds: [embed] })
        } catch (error: any) {
            console.error(error)
            return interaction.reply({
                content: `Une erreur est survenue lors de l'enregistrement du warn dans la base de données.`,
                flags: [MessageFlags.Ephemeral]
            })
        }
    }
}
