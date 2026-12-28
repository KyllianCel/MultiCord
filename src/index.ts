/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-explicit-any */
import 'dotenv/config'
import { Client, GatewayIntentBits, Collection, Partials} from 'discord.js'
import { Shoukaku, Connectors } from 'shoukaku'
import { readdirSync, lstatSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import type ApplicationCommand from './templates/ApplicationCommand.js'
import type Event from './templates/Event.js'
import type MessageCommand from './templates/MessageCommand.js'
import deployGlobalCommands from './deployGlobalCommands.js'
import prisma from './database.js'

const { TOKEN } = process.env
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Client
global.client = Object.assign(
    new Client({
        intents: [
            GatewayIntentBits.Guilds,
            GatewayIntentBits.GuildVoiceStates,
            GatewayIntentBits.GuildMessages,
            GatewayIntentBits.MessageContent
        ],
        partials: [Partials.Channel]
    }),
    {
        commands: new Collection<string, ApplicationCommand>(),
        msgCommands: new Collection<string, MessageCommand>()
    }
)


// Lavalink
const Nodes = [{
    name: 'LocalNode',
    url: 'localhost:2333',
    auth: process.env.LAVALINK_PASSWORD ?? '',
}];

const shoukaku = new Shoukaku(new Connectors.DiscordJS(client), Nodes, {
    reconnectTries: 10,
    reconnectInterval: 5
});
(client as any).shoukaku = shoukaku;
(client as any).queues = new Map();
(client as any).idleTimers = new Map();

shoukaku.on('ready', (name) => console.log(`✅ Lavalink Node "${name}" prêt !`));
shoukaku.on('error', (name, error) => console.error(`❌ Erreur Lavalink:`, error));

// Loader
const commandsPath = path.join(__dirname, 'commands')
const commandItems = readdirSync(commandsPath)

for (const item of commandItems) {
    const itemPath = path.join(commandsPath, item)
    if (lstatSync(itemPath).isDirectory()) {
        const folderFiles = readdirSync(itemPath).filter(file => file.endsWith('.js') || file.endsWith('.ts'))
        
        for (const file of folderFiles) {
            const filePath = path.join(itemPath, file)
            
            try {
                const imported = await import(`file://${filePath}`)
                const command = imported.default

                // Vérification de sécurité
                if (!command || !command.data || !command.data.name) {
                    console.warn(`⚠️ Le fichier "${file}" dans "${item}" n'est pas une commande valide (export default ou data.name manquant).`)
                    continue
                }

                command.category = item 
                client.commands.set(command.data.name, command)
                console.log(`✅ Commande chargée : ${command.data.name}`) 
                
            } catch (error) {
                console.error(`❌ Erreur lors du chargement de ${file} :`, error)
            }
        }
    }
}

const eventsPath = path.join(__dirname, 'events')
const eventFiles = readdirSync(eventsPath).filter(f => f.endsWith('.js') || f.endsWith('.ts'))
for (const file of eventFiles) {
    const filePath = path.join(eventsPath, file)
    const event: Event = (await import(`file://${filePath}`)).default as Event
    if (event.once) client.once(event.name, (...args) => event.execute(...args))
    else client.on(event.name, (...args) => event.execute(...args))
}

// Login
await client.login(TOKEN)
if (process.argv.includes('--deploy')) {
    await deployGlobalCommands();
}

const shutdown = async (signal: string) => {
    console.log(`🛑 Arrêt propre (${signal})...`);
    try {
        await prisma.$disconnect();
        client.destroy();
    } catch (err) {
        console.error('Erreur lors de la fermeture :', err);
    }
    process.exit(0);
};
process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
process.on('SIGINT', () => { void shutdown('SIGINT'); });