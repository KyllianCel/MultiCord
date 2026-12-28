import {
    SlashCommandBuilder,
    MessageFlags,
    InteractionContextType,
    GuildMember
} from 'discord.js';

export default {
    data: new SlashCommandBuilder()
        .setName('stop')
        .setDescription('Arrête la musique et vide la file')
        .setContexts(InteractionContextType.Guild),

    async execute(interaction: any) {
        const client = interaction.client as any;
        const shoukaku = client.shoukaku;
        const guildId = interaction.guildId!;

        const player = shoukaku.players.get(guildId);
        const queue = client.queues.get(guildId);

        // Vérification si un player existe
        if (!player) {
            const msg = "❌ Rien ne tourne actuellement.";
            if (interaction.replied || interaction.deferred) {
                return interaction.followUp({ content: msg, flags: [MessageFlags.Ephemeral] });
            }
            return interaction.reply({ content: msg, flags: [MessageFlags.Ephemeral] });
        }

        const member = interaction.member as GuildMember | null;
        const userChannelId = member?.voice?.channelId;
        const botChannelId = interaction.guild?.members.me?.voice?.channelId;
        if (!userChannelId || (botChannelId && userChannelId !== botChannelId)) {
            const msg = "❌ Tu dois être dans le même salon vocal que le bot !";
            if (interaction.replied || interaction.deferred) {
                return interaction.followUp({ content: msg, flags: [MessageFlags.Ephemeral] });
            }
            return interaction.reply({ content: msg, flags: [MessageFlags.Ephemeral] });
        }

        try {
            // Nettoyage de l'interface et du collector
            if (queue?.collector) queue.collector.stop();
            if (queue && queue.message) {
                await queue.message.edit({ components: [] }).catch(() => {});
            }

            const idleTimers = (client as any).idleTimers;
            if (idleTimers && idleTimers.has(guildId)) {
                clearTimeout(idleTimers.get(guildId));
                idleTimers.delete(guildId);
            }

            // On vide la file et on quitte
            client.queues.delete(guildId);
            await shoukaku.leaveVoiceChannel(guildId);

            const content = `⏹️ Musique arrêtée par <@${interaction.user.id}> !`;
            return interaction.reply({ content });

        } catch (e) {
            console.error(e);
            const errorMsg = "❌ Erreur lors de l'arrêt.";
            if (interaction.replied || interaction.deferred) return interaction.followUp({ content: errorMsg, flags: [MessageFlags.Ephemeral] });
            return interaction.reply({ content: errorMsg, flags: [MessageFlags.Ephemeral] });
        }
    },
};