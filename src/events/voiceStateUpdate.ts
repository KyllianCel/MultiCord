import { VoiceState } from 'discord.js';

const leaveTimeouts = new Map<string, NodeJS.Timeout>();

export default {
    name: 'voiceStateUpdate',
    once: false,
    async execute(oldState: VoiceState, newState: VoiceState) {
        const client = oldState.client as any;
        const guildId = oldState.guild.id;
        const shoukaku = client.shoukaku;

        const player = shoukaku.players.get(guildId);
        if (!player) return;

        // On utilise l'ID du salon où le bot est connecté selon Discord
        const botChannelId = oldState.guild.members.me?.voice.channelId;
        if (!botChannelId) return;

        // Si quelqu'un quitte le salon du bot
        if (oldState.channelId === botChannelId && newState.channelId !== botChannelId) {
            const channel = oldState.guild.channels.cache.get(botChannelId) as any;
            if (!channel) return;

            const humanMembers = channel.members.filter((m: any) => !m.user.bot);
            
            console.log(`👥 Membres restants dans le vocal : ${humanMembers.size}`);

            if (humanMembers.size === 0 && !leaveTimeouts.has(guildId)) {
                console.log(`⏱️ Salon vide ! Déconnexion dans 5 secondes...`);

                const timeout = setTimeout(async () => {
                    const queue = client.queues.get(guildId);
                    if (queue?.collector) queue.collector.stop();
                    if (queue?.message) await queue.message.edit({ components: [] }).catch(() => {});
                    if (client.idleTimers?.has(guildId)) {
                        clearTimeout(client.idleTimers.get(guildId));
                        client.idleTimers.delete(guildId);
                    }
                    client.queues.delete(guildId);
                    await shoukaku.leaveVoiceChannel(guildId).catch(() => {});
                    console.log(`🚪 Le bot a quitté le salon (vacant).`);
                    leaveTimeouts.delete(guildId);
                }, 5000);

                leaveTimeouts.set(guildId, timeout);
            }
        }

        if (newState.channelId === botChannelId && oldState.channelId !== botChannelId) {
            const timeout = leaveTimeouts.get(guildId);
            if (timeout) {
                clearTimeout(timeout);
                leaveTimeouts.delete(guildId);
                console.log(`✅ Quelqu'un est revenu, annulation de la déconnexion.`);
            }
        }
    }
};