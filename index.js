require("dotenv").config();

const {
    Client,
    GatewayIntentBits,
    EmbedBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ButtonBuilder,
    ButtonStyle,
    PermissionsBitField,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require("discord.js");

const transcript = require("discord-html-transcripts");

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.MessageContent
    ]
});

// ==========================================
// BOT READY
// ==========================================
client.once("ready", () => {
    console.log(`Bot is online as ${client.user.tag}`);
});

// ==========================================
// שליחת הפאנל (מופעל רק בפקודה /panel)
// ==========================================
client.on("interactionCreate", async interaction => {
    if (!interaction.isChatInputCommand()) return;
    if (interaction.commandName !== "panel") return;

    const embed = new EmbedBuilder()
        .setTitle("🔥 Steal City — פתיחת טיקט")
        .setDescription("בחר את סוג הטיקט הרצוי:")
        .setColor("#d99a6c")
        .setImage("https://cdn.discordapp.com/attachments/1442937447733395596/1446267231708123166/QVCVIqM.png");

    const menu = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
            .setCustomId("open_ticket")
            .setPlaceholder("בחר סוג טיקט…")
            .addOptions([
                { label: "תלונה על שחקן", value: "player_report", emoji: "🧑‍⚖️" },
                { label: "תלונה על הרחקה מפשע", value: "crime_ban", emoji: "🚫" },
                { label: "שאלה", value: "question", emoji: "❓" }
            ])
    );

    await interaction.channel.send({ embeds: [embed], components: [menu] });
    interaction.reply({ content: "✔️ הפאנל נשלח!", ephemeral: true });
});

// ==========================================
// פתיחת טיקט
// ==========================================
client.on("interactionCreate", async interaction => {
    if (!interaction.isStringSelectMenu()) return;
    if (interaction.customId !== "open_ticket") return;

    const category = interaction.guild.channels.cache.get(process.env.CATEGORY_ID);
    if (!category) return interaction.reply({ content: "⚠️ Category לא נמצא!", ephemeral: true });

    const type = interaction.values[0];
    const user = interaction.user;

    let title, channelName, staffEmoji;

    if (type === "player_report") {
        title = "🧑‍⚖️ תלונה על שחקן";
        channelName = `report-${user.username}`;
        staffEmoji = "🧑‍⚖️";
    } else if (type === "crime_ban") {
        title = "🚫 תלונה על הרחקה מפשע";
        channelName = `crimeban-${user.username}`;
        staffEmoji = "🚫";
    } else {
        title = "❓ שאלה לצוות";
        channelName = `question-${user.username}`;
        staffEmoji = "❓";
    }

    // מניעת פתיחת טיקט כפול
    const duplicate = interaction.guild.channels.cache.find(ch => ch.name === channelName);
    if (duplicate)
        return interaction.reply({
            content: `⚠️ כבר יש לך טיקט פתוח: <#${duplicate.id}>`,
            ephemeral: true
        });

    // יצירת ערוץ טיקט
    const ticket = await interaction.guild.channels.create({
        name: channelName,
        parent: category.id,
        type: 0,
        permissionOverwrites: [
            {
                id: interaction.guild.id,
                deny: [PermissionsBitField.Flags.ViewChannel]
            },
            {
                id: user.id,
                allow: [
                    PermissionsBitField.Flags.ViewChannel,
                    PermissionsBitField.Flags.SendMessages,
                    PermissionsBitField.Flags.ReadMessageHistory
                ]
            }
        ]
    });

    // כפתור Claim
    const claimBtn = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId("claim_ticket")
            .setLabel("Claim")
            .setStyle(ButtonStyle.Success)
    );

    // כפתור Add Member
    const addMemberBtn = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId("add_member")
            .setLabel("➕ הוסף חבר לטיקט")
            .setStyle(ButtonStyle.Primary)
    );

    // כפתור סגירה
    const closeBtn = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId("close_ticket")
            .setLabel("🔒 סגור טיקט")
            .setStyle(ButtonStyle.Danger)
    );

    const embed = new EmbedBuilder()
        .setTitle(title)
        .setDescription("פרט כאן את הבעיה / שאלה שלך ונציג צוות יטפל בכך ✦")
        .setColor("#d99a6c");

    await ticket.send({
        content: `<@${user.id}>`,
        embeds: [embed],
        components: [claimBtn, addMemberBtn, closeBtn]
    });

    interaction.reply({
        content: `✔️ הטיקט שלך נפתח: <#${ticket.id}>`,
        ephemeral: true
    });
});

// ==========================================
// Claim Ticket
// ==========================================
client.on("interactionCreate", async interaction => {
    if (!interaction.isButton()) return;
    if (interaction.customId !== "claim_ticket") return;

    await interaction.channel.permissionOverwrites.edit(interaction.user.id, {
        ViewChannel: true,
        SendMessages: true
    });

    interaction.reply({ content: `✔️ הטיקט נתפס על ידי <@${interaction.user.id}>`, ephemeral: false });
});

// ==========================================
// Add Member
// ==========================================
client.on("interactionCreate", async interaction => {
    if (!interaction.isButton()) return;
    if (interaction.customId !== "add_member") return;

    const modal = new ModalBuilder()
        .setCustomId("add_member_modal")
        .setTitle("הוספת משתמש לטיקט");

    const input = new TextInputBuilder()
        .setCustomId("user_id_input")
        .setLabel("ID של המשתמש")
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

    modal.addComponents(new ActionRowBuilder().addComponents(input));

    await interaction.showModal(modal);
});

client.on("interactionCreate", async interaction => {
    if (!interaction.isModalSubmit()) return;
    if (interaction.customId !== "add_member_modal") return;

    const userId = interaction.fields.getTextInputValue("user_id_input");

    const member = await interaction.guild.members.fetch(userId).catch(() => null);
    if (!member)
        return interaction.reply({ content: "❌ משתמש לא נמצא!", ephemeral: true });

    await interaction.channel.permissionOverwrites.edit(member.id, {
        ViewChannel: true,
        SendMessages: true
    });

    interaction.reply({ content: `✔️ נוסף בהצלחה: <@${member.id}>`, ephemeral: false });
});

// ==========================================
// Close Ticket + Transcript
// ==========================================
client.on("interactionCreate", async interaction => {
    if (!interaction.isButton()) return;
    if (interaction.customId !== "close_ticket") return;

    await interaction.reply({ content: "🔒 הטיקט נסגר, יימחק עוד רגע…", ephemeral: true });

    const logsChannel = interaction.guild.channels.cache.get(process.env.TRANSCRIPTS_CHANNEL_ID);

    const attachment = await transcript.createTranscript(interaction.channel, {
        limit: -1,
        returnBuffer: false,
        fileName: `ticket-${interaction.channel.id}.html`
    });

    if (logsChannel)
        logsChannel.send({
            content: `📄 טרנסקריפט של הטיקט <#${interaction.channel.id}>`,
            files: [attachment]
        });

    setTimeout(() => {
        interaction.channel.delete().catch(() => {});
    }, 4000);
});

// ==========================================
// LOGIN
// ==========================================
client.login(process.env.TOKEN);
