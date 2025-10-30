import express from "express";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";

dotenv.config();
const app = express();
app.use(express.json());

// === MongoDB Connection ===
mongoose.connect("mongodb://127.0.0.1:27017/bankDB")
  .then(() => console.log("✅ MongoDB connected"))
  .catch(err => console.error(err));

// === User Schema ===
const userSchema = new mongoose.Schema({
  name: String,
  username: String,
  password: String,
  balance: { type: Number, default: 0 }
});

const User = mongoose.model("User", userSchema);

// === JWT Secret Key ===
const JWT_SECRET = process.env.JWT_SECRET || "mysecretkey";

// === Middleware to verify JWT ===
const authenticateToken = (req, res, next) => {
  const token = req.headers["authorization"];
  if (!token) return res.status(401).json({ message: "Token required" });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ message: "Invalid or expired token" });
    req.user = user;
    next();
  });
};

// === Route 1: Login (Generate Token) ===
app.post("/login", async (req, res) => {
  const { username, password } = req.body;
  const user = await User.findOne({ username, password });
  if (!user) return res.status(401).json({ message: "Invalid credentials" });

  const token = jwt.sign({ id: user._id, username: user.username }, JWT_SECRET, { expiresIn: "1h" });
  res.json({ token });
});

// === Route 2: Protected - Get Balance ===
app.get("/balance", authenticateToken, async (req, res) => {
  const user = await User.findById(req.user.id);
  res.json({ balance: user.balance });
});

// === Route 3: Protected - Deposit Money ===
app.post("/deposit", authenticateToken, async (req, res) => {
  const { amount } = req.body;
  const user = await User.findById(req.user.id);

  user.balance += amount;
  await user.save();
  res.json({ message: `Deposited $${amount}`, newBalance: user.balance });
});

// === Route 4: Protected - Withdraw Money ===
app.post("/withdraw", authenticateToken, async (req, res) => {
  const { amount } = req.body;
  const user = await User.findById(req.user.id);

  if (user.balance < amount)
    return res.status(400).json({ message: "Insufficient balance" });

  user.balance -= amount;
  await user.save();
  res.json({ message: `Withdrew $${amount}`, newBalance: user.balance });
});

// === Route 5: Create Sample Users ===
app.post("/create-users", async (req, res) => {
  await User.deleteMany({});
  const users = await User.insertMany([
    { name: "Alice", username: "alice", password: "123", balance: 1000 },
    { name: "Bob", username: "bob", password: "123", balance: 500 }
  ]);
  res.status(201).json({ message: "Users created", users });
});

// === Route 6: Transfer Money Between Users ===
app.post("/transfer", async (req, res) => {
  const { fromUserId, toUserId, amount } = req.body;

  const sender = await User.findById(fromUserId);
  const receiver = await User.findById(toUserId);

  if (!sender || !receiver)
    return res.status(404).json({ message: "One or both users not found" });

  if (sender.balance < amount)
    return res.status(400).json({ message: "Insufficient balance" });

  sender.balance -= amount;
  receiver.balance += amount;

  await sender.save();
  await receiver.save();

  res.json({
    message: `Transferred $${amount} from ${sender.name} to ${receiver.name}`,
    senderBalance: sender.balance,
    receiverBalance: receiver.balance
  });
});

// === Start Server ===
app.listen(3000, () => console.log("🚀 Server running at http://localhost:3000"));
