import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
} from "discord.js";
import fs from "fs/promises";
import path from "path";

const TOKEN =
  process.env.DISCORD_TOKEN ||
  "MTU4Mzg0NzAzOTI1NzY4MjAzMw.GpVibd.XqB_LbGrk5tShkySzLTb4df5BlqhHadESWiUhY";
const CLIENT_ID = process.env.CLIENT_ID || "1583847039257682033";
const GUILD_ID = process.env.GUILD_ID || "";
const DATA_FILE = path.resolve("./data.json");

const defaultData = {
  urlSteps: [
    "https://example.com/step-1",
    "https://example.com/step-2",
    "https://example.com/step-3",
  ],
  keys: [
    {
      code: "FF-KEY-123",
      game: "Blox Fruits",
      usedBy: null,
      usedAt: null,
    },
  ],
  accounts: [
    {
      id: "BF-RND-1",
      game: "Blox Fruits",
      mode: "random",
      title: "Acc Blox Fruits Random #1",
      details: "user_demo:pass_demo",
      price: 0,
      claimedBy: null,
    },
    {
      id: "BF-SELL-1",
      game: "Blox Fruits",
      mode: "sell",
      title: "Acc Blox Fruits Godhuman #1",
      details: "user_vip:pass_vip",
      price: 150000,
      claimedBy: null,
    },
  ],
  orders: [],
};

async function loadData() {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return {
      urlSteps: Array.isArray(parsed.urlSteps) ? parsed.urlSteps : [],
      keys: Array.isArray(parsed.keys) ? parsed.keys : [],
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
    };
  } catch {
    await saveData(defaultData);
    return structuredClone(defaultData);
  }
}

async function saveData(data) {
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2), "utf8");
}

function buildPanelEmbed(data) {
  const randomLeft = data.accounts.filter((a) => a.mode === "random" && !a.claimedBy).length;
  const sellLeft = data.accounts.filter((a) => a.mode === "sell" && !a.claimedBy).length;
  const keyLeft = data.keys.filter((k) => !k.usedBy).length;

  return new EmbedBuilder()
    .setTitle("FREEFORE SHOP — Menu Key, Random & Bán Acc")
    .setColor(0x22c55e)
    .setDescription("Chọn chức năng bên dưới để lấy chuỗi URL nhận key, nhập key quay random hoặc mua acc.")
    .addFields(
      { name: "Acc Random còn", value: String(randomLeft), inline: true },
      { name: "Acc Bán còn", value: String(sellLeft), inline: true },
      { name: "Key khả dụng", value: String(keyLeft), inline: true }
    );
}

function buildPanelRows() {
  const userRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("btn_get_urls").setLabel("Lấy Key / URL").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("btn_open_key_modal").setLabel("Nhập Key & Random").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId("btn_open_shop").setLabel("Mua Acc").setStyle(ButtonStyle.Primary)
  );
  const adminRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("btn_open_post_acc").setLabel("Đăng Acc (Admin)").setStyle(ButtonStyle.Danger)
  );
  return [userRow, adminRow];
}

const commands = [
  new SlashCommandBuilder()
    .setName("panel")
    .setDescription("Gửi bảng menu Nhập Key, Random, Mua Acc & Đăng Acc"),
  new SlashCommandBuilder()
    .setName("seturl")
    .setDescription("Admin: đổi dãy URL làm nhiệm vụ lấy key (cách nhau bởi dấu |)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) =>
      o.setName("urls").setDescription("vd: https://a.com | https://b.com").setRequired(true)
    ),
  new SlashCommandBuilder()
    .setName("addkey")
    .setDescription("Admin: thêm key quay random")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) => o.setName("code").setDescription("Mã key").setRequired(true))
    .addStringOption((o) => o.setName("game").setDescription("Game (vd: Blox Fruits)").setRequired(false)),
  new SlashCommandBuilder()
    .setName("kho")
    .setDescription("Xem thống kê kho acc random, acc bán và key"),
].map((c) => c.toJSON());

async function registerCommands() {
  if (!CLIENT_ID) {
    console.warn("Thiếu CLIENT_ID, bỏ qua đăng ký slash command.");
    return;
  }
  const rest = new REST({ version: "10" }).setToken(TOKEN);
  if (GUILD_ID) {
    await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands });
  } else {
    await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
  }
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
let writeLock = false;

async function withLock(fn) {
  while (writeLock) await new Promise((r) => setTimeout(r, 150));
  writeLock = true;
  try {
    return await fn();
  } finally {
    writeLock = false;
  }
}

client.once(Events.ClientReady, async () => {
  try {
    await registerCommands();
  } catch (err) {
    console.error("Lỗi đăng ký slash command:", err);
  }
  console.log(`Bot online: ${client.user.tag}`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (interaction.isChatInputCommand()) {
    const data = await loadData();

    if (interaction.commandName === "panel") {
      await interaction.reply({ embeds: [buildPanelEmbed(data)], components: buildPanelRows() });
      return;
    }

    if (interaction.commandName === "seturl") {
      const urls = interaction.options
        .getString("urls", true)
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean);
      if (!urls.length) {
        await interaction.reply({ content: "Cần ít nhất 1 URL hợp lệ.", flags: MessageFlags.Ephemeral });
        return;
      }
      await withLock(async () => {
        const cur = await loadData();
        cur.urlSteps = urls;
        await saveData(cur);
      });
      await interaction.reply({
        content: `Đã cập nhật ${urls.length} URL làm key:\n${urls.map((u, i) => `${i + 1}. ${u}`).join("\n")}`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (interaction.commandName === "addkey") {
      const code = interaction.options.getString("code", true).trim();
      const game = interaction.options.getString("game")?.trim() || "Blox Fruits";
      await withLock(async () => {
        const cur = await loadData();
        cur.keys.push({ code, game, usedBy: null, usedAt: null });
        await saveData(cur);
      });
      await interaction.reply({ content: `Đã thêm key **${code}** (${game}).`, flags: MessageFlags.Ephemeral });
      return;
    }

    if (interaction.commandName === "kho") {
      await interaction.reply({ embeds: [buildPanelEmbed(data)], flags: MessageFlags.Ephemeral });
      return;
    }
  }

  if (interaction.isButton()) {
    const data = await loadData();

    if (interaction.customId === "btn_get_urls") {
      const list = data.urlSteps.length
        ? data.urlSteps.map((u, i) => `**Bước ${i + 1}:** ${u}`).join("\n")
        : "Chưa cấu hình URL. Admin dùng `/seturl`.";
      await interaction.reply({
        content: `**Chuỗi URL hoàn thành để nhận key:**\n${list}\n\nXong thì bấm **Nhập Key & Random**.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (interaction.customId === "btn_open_key_modal") {
      const modal = new ModalBuilder().setCustomId("modal_key_random").setTitle("Nhập Key & Quay Random");
      const keyInput = new TextInputBuilder()
        .setCustomId("key_code")
        .setLabel("Mã key của bạn")
        .setStyle(TextInputStyle.Short)
        .setRequired(true);
      const gameInput = new TextInputBuilder()
        .setCustomId("key_game")
        .setLabel("Game (vd: Blox Fruits)")
        .setStyle(TextInputStyle.Short)
        .setValue("Blox Fruits")
        .setRequired(false);
      modal.addComponents(
        new ActionRowBuilder().addComponents(keyInput),
        new ActionRowBuilder().addComponents(gameInput)
      );
      await interaction.showModal(modal);
      return;
    }

    if (interaction.customId === "btn_open_shop") {
      const forSale = data.accounts.filter((a) => a.mode === "sell" && !a.claimedBy).slice(0, 25);
      if (!forSale.length) {
        await interaction.reply({ content: "Hiện chưa có acc bán nào.", flags: MessageFlags.Ephemeral });
        return;
      }
      const select = new StringSelectMenuBuilder()
        .setCustomId("select_buy_acc")
        .setPlaceholder("Chọn acc muốn mua")
        .addOptions(
          forSale.map((a) => ({
            label: `${a.game} - ${a.title}`.slice(0, 100),
            description: `${Number(a.price || 0).toLocaleString("vi-VN")}đ | Mã: ${a.id}`.slice(0, 100),
            value: a.id,
          }))
        );
      await interaction.reply({
        components: [new ActionRowBuilder().addComponents(select)],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (interaction.customId === "btn_open_post_acc") {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
        await interaction.reply({ content: "Chỉ Admin mới dùng được nút Đăng Acc.", flags: MessageFlags.Ephemeral });
        return;
      }
      const modal = new ModalBuilder().setCustomId("modal_post_acc").setTitle("Đăng Acc (Random / Bán)");
      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId("acc_game").setLabel("Game (vd: Blox Fruits)").setStyle(TextInputStyle.Short).setValue("Blox Fruits").setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId("acc_mode").setLabel("Loại: random hoặc sell").setStyle(TextInputStyle.Short).setValue("random").setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId("acc_qty").setLabel("Số lượng").setStyle(TextInputStyle.Short).setValue("1").setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId("acc_price").setLabel("Giá VNĐ (nếu random để 0)").setStyle(TextInputStyle.Short).setValue("0").setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId("acc_info").setLabel("Tên + tk|mk (mỗi dòng 1 acc nếu có)").setStyle(TextInputStyle.Paragraph).setRequired(true)
        )
      );
      await interaction.showModal(modal);
    }
  }

  if (interaction.isStringSelectMenu() && interaction.customId === "select_buy_acc") {
    const accId = interaction.values[0];
    const result = await withLock(async () => {
      const cur = await loadData();
      const acc = cur.accounts.find((a) => a.id === accId && !a.claimedBy);
      if (!acc) return null;
      acc.claimedBy = interaction.user.id;
      cur.orders.push({
        id: "ORD-" + Date.now(),
        accId: acc.id,
        buyerId: interaction.user.id,
        price: acc.price,
        createdAt: new Date().toISOString(),
      });
      await saveData(cur);
      return acc;
    });

    if (!result) {
      await interaction.reply({ content: "Acc này vừa được người khác mua.", flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.reply({
      content: `Đã đặt giữ **${result.title}** (${result.game}) — ${Number(result.price).toLocaleString("vi-VN")}đ.\nThông tin: \`${result.details}\``,
      flags: MessageFlags.Ephemeral,
    });
  }

  if (interaction.isModalSubmit()) {
    if (interaction.customId === "modal_key_random") {
      const code = interaction.fields.getTextInputValue("key_code").trim();
      const game = (interaction.fields.getTextInputValue("key_game") || "Blox Fruits").trim();

      const outcome = await withLock(async () => {
        const cur = await loadData();
        const keyObj = cur.keys.find((k) => k.code === code && !k.usedBy);
        if (!keyObj) return { error: "Key không hợp lệ hoặc đã được sử dụng." };

        const pool = cur.accounts.filter(
          (a) => a.mode === "random" && !a.claimedBy && a.game.toLowerCase() === game.toLowerCase()
        );
        const fallback = pool.length ? pool : cur.accounts.filter((a) => a.mode === "random" && !a.claimedBy);
        if (!fallback.length) return { error: "Kho acc random hiện đã hết hàng." };

        const picked = fallback[Math.floor(Math.random() * fallback.length)];
        keyObj.usedBy = interaction.user.id;
        keyObj.usedAt = new Date().toISOString();
        picked.claimedBy = interaction.user.id;
        await saveData(cur);
        return { picked };
      });

      if (outcome.error) {
        await interaction.reply({ content: outcome.error, flags: MessageFlags.Ephemeral });
        return;
      }
      await interaction.reply({
        content: `Quay thành công **${outcome.picked.title}** (${outcome.picked.game})\nThông tin: \`${outcome.picked.details}\``,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (interaction.customId === "modal_post_acc") {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
        await interaction.reply({ content: "Không có quyền.", flags: MessageFlags.Ephemeral });
        return;
      }
      const game = interaction.fields.getTextInputValue("acc_game").trim();
      const modeRaw = interaction.fields.getTextInputValue("acc_mode").trim().toLowerCase();
      const mode = modeRaw === "sell" || modeRaw === "ban" ? "sell" : "random";
      const qty = Math.max(1, Math.min(50, Number(interaction.fields.getTextInputValue("acc_qty")) || 1));
      const price = Math.max(0, Number(interaction.fields.getTextInputValue("acc_price")) || 0);
      const lines = interaction.fields
        .getTextInputValue("acc_info")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      await withLock(async () => {
        const cur = await loadData();
        for (let i = 0; i < qty; i++) {
          const line = lines[i] || lines[0] || "info_pending";
          cur.accounts.push({
            id: `${game.slice(0, 2).toUpperCase()}-${Date.now()}-${i + 1}`,
            game,
            mode,
            title: `${game} ${mode === "sell" ? "Bán" : "Random"} #${cur.accounts.length + 1}`,
            details: line,
            price: mode === "sell" ? price : 0,
            claimedBy: null,
          });
        }
        await saveData(cur);
      });

      await interaction.reply({
        content: `Đã đăng **${qty} acc** cho **${game}** (chế độ: **${mode}**).`,
        flags: MessageFlags.Ephemeral,
      });
    }
  }
});

client.login(TOKEN);
