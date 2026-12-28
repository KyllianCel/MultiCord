import {
    ChatInputCommandInteraction,
    ButtonInteraction,
    SlashCommandBuilder,
    MessageFlags,
    InteractionContextType,
    GuildMember
} from 'discord.js';

export default {
    data: new SlashCommandBuilder()
        .setName('skip')
        .setDescription('Passe à la musique suivante')
        .setContexts(InteractionContextType.Guild),

    async execute(interaction: ChatInputCommandInteraction | ButtonInteraction) {
        const client = interaction.client as any;
        const shoukaku = client.shoukaku;
        const guildId = interaction.guildId!;

        const player = shoukaku.players.get(guildId);
        const queue = client.queues.get(guildId);

        if (!player) return interaction.reply({ content: "❌ Rien ne tourne.", flags: [MessageFlags.Ephemeral] });

        const member = interaction.member as GuildMember | null;
        const userChannelId = member?.voice?.channelId;
        const botChannelId = interaction.guild?.members.me?.voice?.channelId;
        if (!userChannelId || (botChannelId && userChannelId !== botChannelId)) {
            return interaction.reply({
                content: "❌ Tu dois être dans le même salon vocal que le bot !",
                flags: [MessageFlags.Ephemeral]
            });
        }

        // Si c'est la dernière musique, on appelle STOP
        if (!queue || queue.tracks.length <= 1) {
            return await client.commands.get('stop').execute(interaction);
        }

        try {
            await player.stopTrack(); // Cela déclenchera l'événement 'end' dans play.ts, qui mettra à jour la carte

            const content = `⏩ Musique passée par <@${interaction.user.id}> !`;
            return interaction.reply({ content });
        } catch (e) {
            return interaction.reply({ content: "❌ Erreur skip.", flags: [MessageFlags.Ephemeral] });
        }
    },
};