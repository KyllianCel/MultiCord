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
        .setName('kick')
        .setDescription('Expulser un membre du serveur')
        .addUserOption((option) =>
            option
                .setName('cible')
                .setDescription('Le membre à expulser')
                .setRequired(true)
        )
        .addStringOption((option) =>
            option.setName('raison').setDescription("La raison de l'expulsion")
        )
        .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
        .setContexts(InteractionContextType.Guild),

    async execute(interaction: ChatInputCommandInteraction) {
        const target = interaction.options.getMember('cible') as GuildMember | null
        const reason =
            interaction.options.getString('raison') ?? 'Aucune raison fournie'

        if (!target) {
            return interaction.reply({
                content: 'Utilisateur introuvable.',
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

        // Vérifie si le bot peut kick
        if (!target.kickable) {
            return interaction.reply({
                content:
                    'Je ne peux pas expulser ce membre. Vérifiez que mon rôle est situé au-dessus du sien.',
                flags: [MessageFlags.Ephemeral]
            })
        }

        try {
            await target.send(
                `Tu as été expulsé de **${interaction.guild?.name}** pour la raison suivante : ${reason}`
            )
        } catch {
            console.log("Impossible d'envoyer un DM à l'utilisateur.")
        }

        // L'action réelle
        await target.kick(reason)

        // Création de l'Embed
        const embed = new EmbedBuilder()
            .setColor(0xffa500)
            .setTitle('👢 Membre expulsé')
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

        await sendModLog(interaction.guild, embed)

        return interaction.reply({ embeds: [embed] })
    }
}
