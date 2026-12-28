import {
    ChatInputCommandInteraction,
    SlashCommandBuilder,
    MessageFlags,
    InteractionContextType
} from 'discord.js'
import { GuildQueue, checkSameVoiceChannel } from '../../utils/music.js'

export default {
    data: new SlashCommandBuilder()
        .setName('shuffle')
        .setDescription("Mélange aléatoirement la file d'attente")
        .setContexts(InteractionContextType.Guild),

    async execute(interaction: ChatInputCommandInteraction) {
        const client = interaction.client as any
        const guildId = interaction.guildId!
        const queue: GuildQueue | undefined = client.queues.get(guildId)

        if (!queue || queue.tracks.length <= 2) {
            return interaction.reply({
                content: "❌ Il faut au moins 2 musiques en attente pour mélanger la file.",
                flags: [MessageFlags.Ephemeral]
            })
        }

        const voiceError = checkSameVoiceChannel(interaction)
        if (voiceError) {
            return interaction.reply({ content: voiceError, flags: [MessageFlags.Ephemeral] })
        }

        // Mélange Fisher-Yates sur tracks[1..] sans toucher à la piste en cours (tracks[0])
        for (let i = queue.tracks.length - 1; i > 1; i--) {
            const j = Math.floor(Math.random() * i) + 1
            ;[queue.tracks[i], queue.tracks[j]] = [queue.tracks[j], queue.tracks[i]]
        }

        return interaction.reply(
            `🔀 **${queue.tracks.length - 1}** musique(s) à venir mélangée(s) par <@${interaction.user.id}> !`
        )
    }
}
