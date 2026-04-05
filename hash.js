const bcrypt = require("bcrypt");

async function generateHash() {
    const password = "Admin123"; // your password
    const hash = await bcrypt.hash(password, 10);

    console.log("Hash:", hash);
}

generateHash();