const dotenv = require('dotenv');
dotenv.config();
const fs = require('fs');
const path = require('path');
const cron = require('node-cron');

const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');

// ========== CONFIGURATION ==========
// All hardcoded IDs and configuration values
const CONFIG = {
    // Channel IDs
    WELCOME_CHANNEL_ID: '1293235963799142447',
    INTERVIEW_CHANNEL_ID: '1293235964432351244',
    SIGNIN_CHANNEL_ID: '1293235963799142448',
    COMMAND_CHANNEL_ID: '1322434501456171050', // Updated command channel ID
    
    // Role IDs
    RECRUITER_ROLE_ID: '1362564834906083388',
    
    // Private fields - use environment variables
    NOTIFICATION_USER_ID: process.env.NOTIFICATION_USER_ID,
    GUILD_ID: process.env.GUILD_ID,
    
    // Colors
    DEFAULT_EMBED_COLOR: '#c0f7ff',
    WELCOME_EMBED_COLOR: '#733d7e',
    ANNIVERSARY_COLOR: '#FFD700',
    
    // Member tracking
    MEMBER_TRACKING_FILE: path.join(__dirname, 'member_tracking.json'),
};

// ========== MEMBER TRACKING FUNCTIONS ==========
function loadMemberData() {
    try {
        if (fs.existsSync(CONFIG.MEMBER_TRACKING_FILE)) {
            const data = fs.readFileSync(CONFIG.MEMBER_TRACKING_FILE, 'utf8');
            return JSON.parse(data);
        }
    } catch (error) {
        console.error('Error loading member data:', error);
    }
    return {};
}

function saveMemberData(data) {
    try {
        fs.writeFileSync(CONFIG.MEMBER_TRACKING_FILE, JSON.stringify(data, null, 2));
        return true;
    } catch (error) {
        console.error('Error saving member data:', error);
        return false;
    }
}

function parseDate(dateStr) {
    // Expected format: mm_dd_yy (e.g., 07_13_26)
    const parts = dateStr.split('_');
    if (parts.length !== 3) {
        return null;
    }
    
    const month = parseInt(parts[0]);
    const day = parseInt(parts[1]);
    const year = parseInt(parts[2]);
    
    // Validate numbers
    if (isNaN(month) || isNaN(day) || isNaN(year)) {
        return null;
    }
    
    // Validate month (1-12)
    if (month < 1 || month > 12) {
        return null;
    }
    
    // Validate day (1-31)
    if (day < 1 || day > 31) {
        return null;
    }
    
    // Validate year (allow 00-99 or full year)
    let fullYear;
    if (year >= 0 && year <= 99) {
        // Convert 2-digit year to 4-digit
        // If year is >= 70, assume 19xx, otherwise 20xx
        fullYear = year >= 70 ? 1900 + year : 2000 + year;
    } else if (year >= 1000 && year <= 9999) {
        fullYear = year;
    } else {
        return null;
    }
    
    // Create date and validate it's a real date
    const date = new Date(fullYear, month - 1, day);
    if (date.getMonth() !== month - 1 || date.getDate() !== day) {
        return null; // Invalid date (e.g., Feb 30)
    }
    
    return date;
}

function formatDate(date) {
    return date.toISOString().split('T')[0]; // YYYY-MM-DD format
}

function addMemberToTracking(username, dateStr = null) {
    const data = loadMemberData();
    let joinDate;
    
    if (dateStr) {
        const parsedDate = parseDate(dateStr);
        if (!parsedDate) {
            return { 
                success: false, 
                message: `Invalid date format. Please use mm_dd_yy (e.g., 07_13_26 for July 13, 2026).`
            };
        }
        joinDate = formatDate(parsedDate);
    } else {
        joinDate = new Date().toISOString().split('T')[0]; // Current date
    }
    
    if (data[username]) {
        return { 
            success: false, 
            message: `Member "${username}" is already being tracked. They joined on ${data[username].joinDate}.`
        };
    }
    
    data[username] = {
        joinDate: joinDate,
        displayName: username,
        lastAnniversaryNotified: null, // Track last anniversary milestone notified
    };
    
    if (saveMemberData(data)) {
        return { 
            success: true, 
            message: `Successfully added "${username}" to member tracking with join date: ${joinDate}`
        };
    } else {
        return { 
            success: false, 
            message: 'Failed to save member data. Please check the logs.'
        };
    }
}

function getMemberInfo(username) {
    const data = loadMemberData();
    if (data[username]) {
        return data[username];
    }
    return null;
}

function listAllMembers() {
    const data = loadMemberData();
    return data;
}

function removeMemberFromTracking(username) {
    const data = loadMemberData();
    if (data[username]) {
        delete data[username];
        saveMemberData(data);
        return true;
    }
    return false;
}

// ========== ANNIVERSARY FUNCTIONS ==========
function calculateAnniversary(joinDate) {
    const join = new Date(joinDate);
    const now = new Date();
    
    // Calculate the difference in days
    const diffTime = Math.abs(now - join);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    // Define milestones in days
    const milestones = {
        '2 weeks': 14,
        '3 months': 90,
        '6 months': 180,
        '1 year': 365,
        '2 years': 730,
        '3 years': 1095,
        '4 years': 1460,
        '5 years': 1825,
    };
    
    // Check if today is an anniversary
    const isAnniversary = (diffDays % 365 === 0 && diffDays >= 365) || 
                          diffDays === 14 || 
                          diffDays === 90 || 
                          diffDays === 180;
    
    if (!isAnniversary) {
        return null;
    }
    
    // Determine which milestone
    let milestone = '';
    if (diffDays === 14) milestone = '2 weeks';
    else if (diffDays === 90) milestone = '3 months';
    else if (diffDays === 180) milestone = '6 months';
    else if (diffDays >= 365) {
        const years = Math.floor(diffDays / 365);
        if (years === 1) milestone = '1 year';
        else milestone = `${years} years`;
    }
    
    return {
        milestone,
        days: diffDays,
        joinDate: joinDate,
    };
}

function checkAnniversaries() {
    const data = loadMemberData();
    const today = new Date().toISOString().split('T')[0];
    const anniversaries = [];
    const membersToRemove = [];
    
    for (const [username, info] of Object.entries(data)) {
        const anniversary = calculateAnniversary(info.joinDate);
        if (anniversary) {
            // Check if we've already notified for this milestone
            const milestoneKey = `${today}_${anniversary.milestone}`;
            if (info.lastAnniversaryNotified !== milestoneKey) {
                anniversaries.push({
                    username,
                    ...anniversary,
                    milestoneKey,
                });
            }
        }
    }
    
    return { anniversaries, membersToRemove };
}

function updateLastNotified(username, milestoneKey) {
    const data = loadMemberData();
    if (data[username]) {
        data[username].lastAnniversaryNotified = milestoneKey;
        saveMemberData(data);
        return true;
    }
    return false;
}

// ========== CRON JOB ==========
// Schedule the job to run at noon (12:00 PM) every day
cron.schedule('0 12 * * *', async () => {
    console.log('Running daily anniversary check...');
    await processAnniversaries();
}, {
    timezone: "America/New_York" // Adjust to your timezone
});

async function processAnniversaries() {
    try {
        // Check if bot is ready and has access to the guild
        if (!client.isReady()) {
            console.log('Bot is not ready yet. Skipping anniversary check.');
            return;
        }
        
        const guild = client.guilds.cache.get(CONFIG.GUILD_ID);
        if (!guild) {
            console.error(`Guild with ID ${CONFIG.GUILD_ID} not found!`);
            return;
        }
        
        // Get all tracked members
        const data = loadMemberData();
        const membersToRemove = [];
        const validAnniversaries = [];
        
        // Validate each member is still in the guild
        for (const [username, info] of Object.entries(data)) {
            // Try to find the member by username or display name
            let member = null;
            
            // First try to find by exact username
            member = guild.members.cache.find(m => m.user.username === username || m.displayName === username);
            
            // If not found by exact match, try case-insensitive
            if (!member) {
                member = guild.members.cache.find(m => 
                    m.user.username.toLowerCase() === username.toLowerCase() || 
                    m.displayName.toLowerCase() === username.toLowerCase()
                );
            }
            
            if (!member) {
                // Member not found in guild, mark for removal
                console.log(`Member "${username}" not found in guild. Will be removed from tracking.`);
                membersToRemove.push(username);
            } else {
                // Check for anniversary if member is still in guild
                const anniversary = calculateAnniversary(info.joinDate);
                if (anniversary) {
                    const today = new Date().toISOString().split('T')[0];
                    const milestoneKey = `${today}_${anniversary.milestone}`;
                    if (info.lastAnniversaryNotified !== milestoneKey) {
                        validAnniversaries.push({
                            username,
                            ...anniversary,
                            milestoneKey,
                        });
                    }
                }
            }
        }
        
        // Remove members that are no longer in the guild
        for (const username of membersToRemove) {
            removeMemberFromTracking(username);
            console.log(`Removed "${username}" from tracking (not in guild).`);
        }
        
        if (validAnniversaries.length === 0) {
            console.log('No valid anniversaries to notify today.');
            return;
        }
        
        console.log(`Found ${validAnniversaries.length} anniversary(ies) to notify.`);
        
        // Get the notification user
        const notificationUser = await client.users.fetch(CONFIG.NOTIFICATION_USER_ID);
        if (!notificationUser) {
            console.error('Notification user not found!');
            return;
        }
        
        // Send a DM to the notification user
        let message = '🎉 **Member Anniversary Reminders** 🎉\n\n';
        message += `Today's anniversaries (${new Date().toISOString().split('T')[0]}):\n\n`;
        
        for (const anniversary of validAnniversaries) {
            message += `• **${anniversary.username}** - ${anniversary.milestone} anniversary! (${anniversary.days} days)\n`;
            
            // Update the notification status
            updateLastNotified(anniversary.username, anniversary.milestoneKey);
        }
        
        // Send the DM
        await notificationUser.send(message);
        console.log(`Anniversary notifications sent to ${notificationUser.tag}`);
        
        // Also log to console
        console.log('Anniversary notifications sent:', validAnniversaries.map(a => `${a.username} (${a.milestone})`).join(', '));
        
    } catch (error) {
        console.error('Error processing anniversaries:', error);
    }
}

// ========== BOT INITIALIZATION ==========
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.DirectMessages,
    ],
});

client.login(process.env.DISCORD_TOKEN).then(() => {
    console.log('Bot logged in successfully!');
}).catch(err => {
    console.error('Error logging in:', err);
});

client.on("clientReady", () => {
    console.log('Bot is online and ready!');
    console.log(`Anniversary check scheduled for 12:00 PM daily (${cron.getTasks().size} cron job(s) running)`);
    console.log(`Monitoring guild: ${client.guilds.cache.get(CONFIG.GUILD_ID)?.name || 'Unknown'}`);
});

// ========== STATE VARIABLES ==========
let makingNewEmbed = false;
let attempEditEmbed = false;
let editingSelectedEmbed = false;
let waitingForChannel = false;
let waitingForTitle = false;
let waitingForText = false;
let waitingForColor = false;
let waitingForEditingChoice = false;
let targetChannel = null;
let targetEmbed = null;
let customTitle = "";
let customText = "";
let customColor = CONFIG.DEFAULT_EMBED_COLOR;

// ========== HELPERS ==========
function resetEmbedStates() {
    waitingForChannel = false;
    waitingForTitle = false;
    waitingForText = false;
    waitingForColor = false;
    waitingForEditingChoice = false;
    targetChannel = null;
    targetEmbed = null;
    customTitle = "";
    customText = "";
    customColor = CONFIG.DEFAULT_EMBED_COLOR;
    makingNewEmbed = false;
    attempEditEmbed = false;
    editingSelectedEmbed = false;
}

// ========== EVENT HANDLERS ==========
client.on("messageCreate", async (message) => {
    if (message.channel.type !== 0 || message.author.bot) return;

    // ===== COMMAND CHANNEL =====
    if (message.channel.id === CONFIG.COMMAND_CHANNEL_ID) {
        await handleCommands(message);
        return;
    }
});

// ========== COMMAND HANDLER ==========
async function handleCommands(message) {
    const content = message.content;

    // Help command
    if (content === 'help' || content === 'Help') {
        await message.reply(`
            The commands you can use are:
            \`\`\`
            bot_make_embed (create an embed)
            bot_cancel_make_embed (discard embed creation)
            bot_edit_embed (edit an already existing embed)
            bot_cancel_edit_embed (discard editing an embed)
            bot_add_member_<username> (add a member with current date)
            bot_add_member_<username>_mm_dd_yy (add a member with specific date)
            bot_check_member_<username> (check member's join date)
            bot_list_members (list all tracked members)
            \`\`\``);
        return;
    }

    // Member tracking commands
    if (content.startsWith('bot_add_member_')) {
        // Remove the command prefix
        let rest = content.substring('bot_add_member_'.length).trim();
        
        // Check if there's a date component (format: username_mm_dd_yy)
        const parts = rest.split('_');
        let username, dateStr;
        
        // Check if we have at least 4 parts (username + 3 date parts)
        if (parts.length >= 4) {
            // The last 3 parts should be the date
            const potentialDate = parts.slice(-3).join('_');
            // Check if it's a valid date format
            const dateParts = potentialDate.split('_');
            if (dateParts.length === 3 && 
                !isNaN(dateParts[0]) && !isNaN(dateParts[1]) && !isNaN(dateParts[2])) {
                // It's a date!
                dateStr = potentialDate;
                username = parts.slice(0, -3).join('_');
            } else {
                // Not a date, treat the whole thing as username
                username = rest;
            }
        } else {
            // Not enough parts for a date
            username = rest;
        }
        
        if (!username) {
            await message.reply('Please provide a username. Example: `bot_add_member_JohnDoe` or `bot_add_member_JohnDoe_07_13_26`');
            return;
        }
        
        const result = addMemberToTracking(username, dateStr);
        await message.reply(result.message);
        return;
    }

    if (content.startsWith('bot_check_member_')) {
        const username = content.substring('bot_check_member_'.length).trim();
        if (!username) {
            await message.reply('Please provide a username. Example: `bot_check_member_JohnDoe`');
            return;
        }
        
        const memberInfo = getMemberInfo(username);
        if (memberInfo) {
            await message.reply(`📋 **Member Info for ${username}**\n📅 Join Date: ${memberInfo.joinDate}\n🆔 Username: ${memberInfo.displayName}`);
        } else {
            await message.reply(`Member "${username}" not found in tracking system.`);
        }
        return;
    }

    if (content === 'bot_list_members') {
        const members = listAllMembers();
        const memberNames = Object.keys(members);
        
        if (memberNames.length === 0) {
            await message.reply('No members are currently being tracked.');
            return;
        }
        
        let response = '📋 **Tracked Members:**\n\n';
        memberNames.forEach(name => {
            const info = members[name];
            response += `• **${name}** - Joined: ${info.joinDate}\n`;
        });
        
        // Split response if too long (Discord has a 2000 character limit)
        if (response.length > 2000) {
            const chunks = response.match(/[\s\S]{1,1900}/g) || [];
            for (const chunk of chunks) {
                await message.reply(chunk);
            }
        } else {
            await message.reply(response);
        }
        return;
    }

    // Embed creation
    if (content === 'bot_make_embed') {
        if (makingNewEmbed || attempEditEmbed || editingSelectedEmbed) {
            await message.reply('I am already in the middle of another process. Please complete or cancel it.');
            return;
        }
        waitingForChannel = true;
        makingNewEmbed = true;
        await message.reply('In which channel would you like to generate the embed?');
        return;
    }

    if (content === 'bot_cancel_make_embed') {
        if (makingNewEmbed) {
            resetEmbedStates();
            await message.reply('Canceled making the embed.');
        } else {
            await message.reply('There is no embed creation process to cancel.');
        }
        return;
    }

    // Embed editing
    if (content === 'bot_edit_embed') {
        if (makingNewEmbed || attempEditEmbed || editingSelectedEmbed) {
            await message.reply('I am already in the middle of another process. Please complete or cancel it.');
            return;
        }
        waitingForChannel = true;
        attempEditEmbed = true;
        await message.reply('In which channel is the embed you would like to edit?');
        return;
    }

    if (content === 'bot_cancel_edit_embed') {
        if (attempEditEmbed || editingSelectedEmbed) {
            resetEmbedStates();
            await message.reply('Canceled editing the embed.');
        } else {
            await message.reply('There is no embed editing process to cancel.');
        }
        return;
    }

    // Handle state-based responses
    await handleStateResponses(message);
}

// ========== STATE RESPONSES ==========
async function handleStateResponses(message) {
    // Waiting for channel
    if (waitingForChannel) {
        const channelName = message.content.trim();
        targetChannel = message.guild.channels.cache.find(ch => ch.name === channelName && ch.isTextBased());

        if (targetChannel) {
            waitingForChannel = false;
            waitingForTitle = true;
            const action = makingNewEmbed ? 'embed' : 'embed you would like to edit';
            await message.reply(`Channel "${channelName}" selected. What title would you like for the ${action}?`);
        } else {
            await message.reply(`Channel "${channelName}" not found or is not a text channel. Please try again.`);
        }
        return;
    }

    // Waiting for title
    if (waitingForTitle) {
        customTitle = message.content.trim();

        if (makingNewEmbed) {
            waitingForTitle = false;
            waitingForText = true;
            await message.reply(`Title saved. What body text would you like for the embed?`);
        } else if (attempEditEmbed) {
            await findAndSelectEmbed(message);
        } else if (editingSelectedEmbed) {
            await updateEmbedTitle(message);
        }
        return;
    }

    // Waiting for text
    if (waitingForText) {
        customText = message.content.trim();

        if (makingNewEmbed) {
            waitingForText = false;
            waitingForColor = true;
            await message.reply(`Text saved. Please provide a color code for the embed in the format "#RRGGBB". For example: "#c0f7ff".`);
        } else if (editingSelectedEmbed) {
            await updateEmbedText(message);
        }
        return;
    }

    // Waiting for color
    if (waitingForColor) {
        const colorInput = message.content.trim();
        const colorRegex = /^#[0-9A-Fa-f]{6}$/;

        if (!colorRegex.test(colorInput)) {
            await message.reply('Invalid color code. Please provide a valid hex code in the format "#RRGGBB". For example: "#c0f7ff".');
            return;
        }

        customColor = colorInput;
        waitingForColor = false;

        if (makingNewEmbed) {
            await sendEmbed(message);
        } else if (editingSelectedEmbed) {
            await updateEmbedColor(message);
        }
        return;
    }

    // Waiting for editing choice
    if (waitingForEditingChoice) {
        const choice = message.content;
        if (choice === '1') {
            attempEditEmbed = false;
            editingSelectedEmbed = true;
            waitingForTitle = true;
            await message.reply('Please enter the new title');
        } else if (choice === '2') {
            attempEditEmbed = false;
            editingSelectedEmbed = true;
            waitingForText = true;
            await message.reply('Please enter new text');
        } else if (choice === '3') {
            attempEditEmbed = false;
            editingSelectedEmbed = true;
            waitingForColor = true;
            await message.reply('Please enter new colour');
        } else {
            await message.reply('That is not a valid choice');
        }
    }
}

// ========== EMBED FUNCTIONS ==========
async function findAndSelectEmbed(message) {
    try {
        const messages = await targetChannel.messages.fetch({ limit: 100 });
        for (const searchMessage of messages.values()) {
            if (searchMessage.embeds.length > 0) {
                for (const embed of searchMessage.embeds) {
                    if (embed.title === customTitle) {
                        targetEmbed = searchMessage;
                        waitingForTitle = false;
                        waitingForEditingChoice = true;
                        await message.reply('Embed located. What part of the embed would you like to change?\nTitle: 1\nText: 2\nColour: 3');
                        return;
                    }
                }
            }
        }
        await message.reply('Embed with that title not found in the last 100 messages.');
    } catch (error) {
        console.error("Error fetching messages:", error);
        await message.reply('Error searching for the embed. Please try again.');
    }
}

async function updateEmbedTitle(message) {
    const oldEmbed = targetEmbed.embeds[0];
    const updatedEmbed = EmbedBuilder.from(oldEmbed).setTitle(customTitle);
    await targetEmbed.edit({ embeds: [updatedEmbed] });
    editingSelectedEmbed = false;
    waitingForTitle = false;
    await message.reply('Embed title updated successfully!');
}

async function updateEmbedText(message) {
    const oldEmbed = targetEmbed.embeds[0];
    const updatedEmbed = EmbedBuilder.from(oldEmbed).setDescription(customText);
    await targetEmbed.edit({ embeds: [updatedEmbed] });
    editingSelectedEmbed = false;
    waitingForText = false;
    await message.reply('Embed text updated successfully!');
}

async function updateEmbedColor(message) {
    const oldEmbed = targetEmbed.embeds[0];
    const updatedEmbed = EmbedBuilder.from(oldEmbed).setColor(customColor);
    await targetEmbed.edit({ embeds: [updatedEmbed] });
    editingSelectedEmbed = false;
    waitingForColor = false;
    await message.reply('Embed color updated successfully!');
}

async function sendEmbed(message) {
    const embed = {
        color: parseInt(customColor.slice(1), 16),
        title: customTitle,
        description: customText,
    };

    try {
        await targetChannel.send({ embeds: [embed] });
        console.log(`Embed sent to "${targetChannel.name}" with title: "${customTitle}"`);
        await message.reply(`Embed successfully sent to "${targetChannel.name}"!`);
    } catch (err) {
        console.error(`Error sending embed:`, err);
        await message.reply('There was an error sending the embed. Please try again later.');
    } finally {
        resetEmbedStates();
    }
}

// ========== GUILD MEMBER ADD ==========
client.on("guildMemberAdd", async (member) => {
    console.log(`New member joined: ${member.user.tag} (${member.user.id})`);

    const channel = member.guild.channels.cache.get(CONFIG.WELCOME_CHANNEL_ID);

    if (!channel) {
        console.error(`Welcome channel not found.`);
        return;
    }

    const welcomeEmbed = new EmbedBuilder()
        .setColor(CONFIG.WELCOME_EMBED_COLOR)
        .setTitle(`- Welcome to ${member.guild.name} !!`)
        .setDescription(
            `\nWhile you wait for your interview, please make sure to ` +
            `<#${CONFIG.SIGNIN_CHANNEL_ID}>\n\n` +
            `Afterwards, please let us know when you'll be able to have a 15 minute voice-chat interview with our leaders in ` +
            `<#${CONFIG.INTERVIEW_CHANNEL_ID}>\n\n` +
            `Thank you, and good luck! ^-^`
        );

    await channel.send({ embeds: [welcomeEmbed] });
    console.log(`Welcome message sent to ${member.user.tag}`);

    const recruiterRole = member.guild.roles.cache.get(CONFIG.RECRUITER_ROLE_ID);

    if (recruiterRole) {
        await channel.send({
            content: `${recruiterRole} - New member ${member.user.username} has joined and needs an interview!`
        });
        console.log(`Recruiter ping sent for ${member.user.tag}`);
    } else {
        console.error('Recruiter role not found.');
    }
});

// ========== ERROR HANDLING ==========
client.on('error', (err) => {
    console.error('Bot encountered an error:', err);
});