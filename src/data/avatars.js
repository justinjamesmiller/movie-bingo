// Shared pool of avatar emoji -- assigned randomly on join (avoiding a
// duplicate with any other currently-seated player when possible) and
// pickable via the Change Name and Avatar modal.
//
// Each emoji belongs to exactly one group. The game-relay Edge Function
// validates against this list, so redeploy it after adding avatars.
const group = (label, emoji) => ({ label, avatars: emoji.split(' ') });

export const AVATAR_GROUPS = [
  group('Movie Night', '🎬 🍿 🎥 📼 🎞️ 🎟️ 📀 📽️ 🤓 😎 🛋️ 🥤 ⭐ 🌟'),
  group('Horror', '👻 🔪 🧟 💀 🦇 🐺 🧛 🩸 🔦 🕸️ ⚰️ 😷 👹 🕯️ 🪦 🧿 🤡 😈 🕷️ 🪓 ⛓️ 🧌 👁️ 🫀 🐀 🏚️ 😱 🪆'),
  group('Comedy', '🤣 🤪 😜 🥸 🤭 🙃 🍌 🥧 🐒 💩 🎈 🤹 🐔 🦆 👔'),
  group('Action', '💣 🎯 🚁 🥋 🥷 💥 🏍️ 🧨 💪 🦸 🦹 🌪️ 🌋 🪂 💼'),
  group('Sci-Fi', '👽 🤖 🚀 🛸 🪐 🌌 👾 🔭 🛰️ 🧬 🦾 ⚡ 🌠 ☄️ 🧑‍🚀 🔋'),
  group('Fantasy', '🐉 👑 🪄 🧙 🧚 🧜 🧞 🔮 🦄 🧝 🏰 🐲 🪞 🍄 🗝️ 🧹 📜 🧙‍♀️'),
  group('Thriller & Crime', '🕵️ 🔍 🚔 💰 💎 🚬 🔫 🧩 🖤 🌃 🚨 🔐 🧤'),
  group('Romance', '💔 💘 💖 💋 🌹 💍 💌 😍 🥰 👰 🤵 🦢 🎀 👒'),
  group('Drama', '🎭 🧠 😭 🥺 😢 ⚖️ 🧑‍⚖️ 🌧️ 🥀 💧 ⏳ ☕'),
  group('Documentary', '🎙️ 📰 🌍 🐘 🦁 🐧 🐋 🦉 🔬 🐢 🦍'),
  group('Adventure', '🧭 🗺️ ⛵ 🦜 ⚓ 🏝️ 🧗 🏕️ 🦖 🤿 🛶 🏔️ 🪝 🐊 🦈 🐍 🦂'),
  group('Animation', '🧸 🐭 🐰 🦊 🐸 🐼 🦋 🎨 ✏️ 🌈 🐙 🐠'),
  group('Biography', '📖 🖋️ 🎓 🏅 🎩 🧑‍🎨 🧑‍🔬 🗳️ 📸 🕰️'),
  group('Family', '🐶 🐱 🐹 🐻 🪁 🍪 🧁 🎠 🛝 🚲 🐣 🦕'),
  group('Christmas', '🎅 🤶 🎄 ⛄ 🦌 🎁 🔔 ❄️ 🧝‍♀️ 🛷 🍬 🥛'),
  group('Halloween', '🎃 👺 🐈 🍭 🍫 🌕 🧛‍♀️ 🧟‍♀️ 🍎 🌽'),
  group("Valentine's Day", '💝 💕 💞 💓 🏹 👼 🍓 💐 💑 🍷'),
  group("New Year's", '🎆 🎇 🥂 🍾 🎊 🎉 🪩 🕛 📅 🥳'),
  group('Thanksgiving', '🦃 🍂 🍁 🌾 🍗 🥖 🍠 🥕 🧺 🙏'),
  group('Easter', '🐇 🥚 🌷 🐥 🌸 🌼 ⛪ 🐑 🧑‍🌾 🍳'),
  group("St. Patrick's Day", '🍀 ☘️ 🌿 🍺 🍻 💚 🪙 🎻 🥔 🥬'),
  group('Hanukkah', '🕎 ✡️ 🍩 🫓 🫒 💙 🔯 📘 🪔 🕍'),
  group('Independence Day', '🗽 🦅 🌭 🍔 🍉 🎺 🏛️ 🧢'),
  group('Lunar New Year', '🧧 🏮 🥟 🍊 🐅 🐎 🐖 🐕 🐓 🐂'),
  group('History', '🏺 🛡️ ⚔️ 🗡️ 🏟️ 🗿 🐪 👸 🤴 🪶 ⛲'),
  group('Music & Musical', '🎤 🎸 🎹 🥁 🎷 🎧 🎵 🎼 💃 🕺 🩰 🧑‍🎤 📻'),
  group('Sport', '🏒 🥅 🏈 🏀 ⚽ ⚾ 🎾 🥊 🏆 🏎️ 🏁 ⛳ 🏄 ⛷️'),
  group('War', '🪖 🎖️ ✈️ 🚢 📯 🕊️ 🥾 🚩'),
  group('Western', '🤠 🌵 🐴 🏜️ 🌅 🚂 🪕 🥩 🦬 ⛏️ 🥃'),
  group('TV / Unscripted', '📺 🧑‍🍳 🍽️ 🩺 🏠 🔨 🎲 ✨ 🧳 💅 🕶️ 🥽 🧪 🛠️'),
];

export const AVATAR_OPTIONS = AVATAR_GROUPS.flatMap((entry) => entry.avatars);
