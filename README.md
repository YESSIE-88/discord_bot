# Discord Bot

A Discord bot for server management featuring embed creation, member tracking with anniversary reminders, and welcome messages.

## Features

- Create and edit custom embeds
- Track member join dates with automatic anniversary reminders
- Automatic welcome messages for new members
- Anniversary reminders for 2 weeks, 3 months, 6 months, 1 year, and annually

## Node.js Installation

### Pop!_OS / Ubuntu / Debian

Install Node.js 20 or higher:

curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

Verify installation:
node --version
npm --version

### Raspberry Pi (Raspberry Pi OS)

Install Node.js 20 or higher:

curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

Verify installation:
node --version
npm --version

Note: On Raspberry Pi, this may take a few minutes to complete.

## Installation

1. Install dependencies:
   npm init -y
   npm install discord.js
   npm install dotenv
   npm install node-cron

2. Create a .env file with:
   DISCORD_TOKEN=your_bot_token_here
   NOTIFICATION_USER_ID=your_discord_user_id
   GUILD_ID=your_server_id

3. Create member_tracking.json (see example below)

4. Run the bot:
   node index.js

## Commands

All commands go in the designated command channel.

help                                   - Show all commands
bot_make_embed                         - Create an embed
bot_cancel_make_embed                  - Cancel embed creation
bot_edit_embed                         - Edit an existing embed
bot_cancel_edit_embed                  - Cancel embed editing
bot_add_member_<username>              - Add member with current date
bot_add_member_<username>_mm_dd_yy     - Add member with specific date
bot_check_member_<username>            - Check member's join date
bot_list_members                       - List all tracked members

## Member Tracking JSON Format

{
  "username": {
    "joinDate": "YYYY-MM-DD",
    "displayName": "username",
    "lastAnniversaryNotified": "YYYY-MM-DD_milestone"
  }
}

Example:
{
  "JohnDoe": {
    "joinDate": "2025-02-23",
    "displayName": "JohnDoe",
    "lastAnniversaryNotified": "2026-02-23_1 year"
  }
}

## Deployment Options

1. Local: node index.js
2. Google App Engine: gcloud app deploy
3. Raspberry Pi/SBC: Run node index.js (recommended for free hosting)

### App Engine Commands
gcloud app versions list               - List deployed versions
gcloud app versions delete VERSION.ID  - Delete a version

To pause the bot on App Engine, redeploy with an invalid token.

## Important Notes

MAKE SURE TO ONLY HAVE THE BOT RUNNING IN ONE INSTANCE AT A TIME!

Running multiple instances can cause duplicate anniversary notifications.

The cron job runs daily at 12:00 PM to check for anniversaries.

## Resources

Setup Guide Used: https://youtu.be/Oy5HGvrxM4o?si=OiitTShQquTSZ8Ca