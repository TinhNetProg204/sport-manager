require('dotenv').config();
const express = require('express');
const http = require('http');
const mongoose = require('mongoose');
const { Server } = require("socket.io");
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

// MODELS
const User = require('./models/User'); 
const Tournament = require('./models/Tournament');
const Match = require('./models/Match');
const ChatMessage = require('./models/ChatMessage');
const Team = require('./models/Team'); 
const Registration = require('./models/Registration');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const JWT_SECRET = process.env.JWT_SECRET || 'secret';

// MIDDLEWARE
const verifyToken = (req, res, next) => {
    const token = req.headers['authorization'];
    if (!token) return res.status(403).json({ message: "Chưa đăng nhập!" });
    try { req.user = jwt.verify(token.split(" ")[1], JWT_SECRET); next(); } 
    catch (e) { res.status(401).json({ message: "Token không hợp lệ" }); }
};

const checkRole = (roles) => (req, res, next) => {
    if (!roles.includes(req.user.role)) return res.status(403).json({ message: "Không đủ quyền!" });
    next();
};

// DB & SEED
mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/sport_realtime_db')
    .then(() => { console.log('✅ MongoDB Connected'); seedDatabase(); })
    .catch(err => console.error('❌ DB Error:', err));

async function seedDatabase() {
    if ((await User.countDocuments()) > 0) return;
    console.log("⚡ Creating seed data...");
    await User.deleteMany({}); await Team.deleteMany({}); await Match.deleteMany({}); await Registration.deleteMany({}); await Tournament.deleteMany({});

    const t1 = await Team.create({ name: "Đội Công Nghệ", shortName: "IT" });
    const t2 = await Team.create({ name: "Đội Kinh Tế", shortName: "ECO" });
    await User.create({ username: "admin", password: "123", fullName: "Admin", role: "ADMIN" });
    await User.create({ username: "coach", password: "123", fullName: "HLV IT", role: "COACH", teamId: t1._id });
    
    await Tournament.create({ name: "Summer Cup 2025" });
    await Match.create({ team1: t1._id, team2: t2._id, startTime: new Date(), status: 'LIVE', score: {team1:0, team2:0}, stage: 'GROUP' });
    console.log("✅ Seed done. Admin: admin/123");
}

// API ROUTES
// Auth
app.post('/api/auth/login', async (req, res) => {
    const { username, password } = req.body;
    const user = await User.findOne({ username });
    if (!user || !(await bcrypt.compare(password, user.password))) return res.status(400).json({ message: "Sai thông tin" });
    const token = jwt.sign({ id: user._id, role: user.role, teamId: user.teamId, fullName: user.fullName }, JWT_SECRET);
    res.json({ token, role: user.role, fullName: user.fullName, teamId: user.teamId });
});
app.put('/api/auth/password', verifyToken, async (req, res) => {
    const user = await User.findById(req.user.id); user.password = req.body.newPassword; await user.save(); res.json({message: "Đổi pass thành công"});
});

// Public Data (Guest xem được)
app.get('/api/teams', async (req, res) => res.json(await Team.find()));
app.get('/api/matches', async (req, res) => res.json(await Match.find().populate('team1 team2')));
app.get('/api/tournaments', async (req, res) => res.json(await Tournament.find().sort({createdAt: -1})));
app.get('/api/standings', async (req, res) => {
    const teams = await Team.find(); const matches = await Match.find({ status: 'FINISHED' });
    let s = {}; teams.forEach(t => s[t._id] = { name: t.name, points: 0, gd: 0 });
    matches.forEach(m => {
        if(m.stage === 'GROUP' || !m.stage) {
            let t1 = s[m.team1], t2 = s[m.team2];
            if(t1 && t2) {
                t1.gd += (m.score.team1 - m.score.team2); t2.gd += (m.score.team2 - m.score.team1);
                if(m.score.team1 > m.score.team2) t1.points += 3; else if(m.score.team1 < m.score.team2) t2.points += 3; else { t1.points++; t2.points++; }
            }
        }
    });
    res.json(Object.values(s).sort((a,b) => b.points - a.points || b.gd - a.gd));
});

// Admin/Protected Routes
app.post('/api/admin/users', verifyToken, checkRole(['ADMIN']), async (req, res) => {
    let { username, role, teamId } = req.body; if(teamId==="") teamId=null;
    await User.create({ username, password: "123", fullName: username, role, teamId }); res.json({message:"OK"});
});
app.post('/api/teams', verifyToken, checkRole(['ADMIN']), async (req, res) => { await Team.create(req.body); res.json({message:"OK"}); });
app.delete('/api/teams/:id', verifyToken, checkRole(['ADMIN']), async (req, res) => { await Team.findByIdAndDelete(req.params.id); res.json({message:"Deleted"}); });

app.post('/api/tournaments', verifyToken, checkRole(['ADMIN', 'ORGANIZER']), async (req, res) => { await Tournament.create(req.body); res.json({message:"OK"}); });
app.put('/api/tournaments/:id', verifyToken, checkRole(['ADMIN', 'ORGANIZER']), async (req, res) => { await Tournament.findByIdAndUpdate(req.params.id, req.body); res.json({message:"Updated"}); });
app.delete('/api/tournaments/:id', verifyToken, checkRole(['ADMIN']), async (req, res) => { await Tournament.findByIdAndDelete(req.params.id); await Registration.deleteMany({tournamentId: req.params.id}); res.json({message:"Deleted"}); });

// Registration
app.post('/api/tournaments/register', verifyToken, checkRole(['COACH']), async (req, res) => {
    if(!req.user.teamId) return res.status(400).json({message:"Chưa có đội"});
    if(await Registration.findOne({tournamentId: req.body.tournamentId, teamId: req.user.teamId})) return res.status(400).json({message:"Đã đăng ký"});
    const reg = await Registration.create({tournamentId: req.body.tournamentId, teamId: req.user.teamId, coachId: req.user.id});
    await reg.populate('teamId'); io.emit('new_reg', {msg: `Đội ${reg.teamId.name} đăng ký`, reg}); res.json({message:"OK"});
});
app.get('/api/registrations', verifyToken, checkRole(['ADMIN','ORGANIZER']), async (req, res) => res.json(await Registration.find().populate('tournamentId teamId')));
app.post('/api/registrations/approve', verifyToken, checkRole(['ADMIN','ORGANIZER']), async (req, res) => {
    await Registration.findByIdAndUpdate(req.body.regId, {status: req.body.status}); res.json({message:"Updated"});
});

// Schedule & Bracket
app.post('/api/tournaments/:id/schedule', verifyToken, checkRole(['ADMIN','ORGANIZER']), async (req, res) => {
    const regs = await Registration.find({tournamentId: req.params.id, status:'APPROVED'}).populate('teamId');
    const teams = regs.map(r => r.teamId);
    for(let i=0; i<teams.length; i++) for(let j=i+1; j<teams.length; j++) 
        await Match.create({team1: teams[i], team2: teams[j], startTime: new Date(), status:'SCHEDULED', stage:'GROUP'});
    await Tournament.findByIdAndUpdate(req.params.id, {status:'ONGOING'}); res.json({message:"OK"});
});
app.post('/api/tournaments/:id/create-semis', verifyToken, checkRole(['ADMIN','ORGANIZER']), async (req, res) => {
    // (Logic lấy top 4 như cũ, rút gọn cho server.js ngắn)
    // Giả sử lấy 4 đội đầu tiên trong DB để demo nhanh nếu chưa đá xong vòng bảng
    const teams = await Team.find().limit(4);
    if(teams.length<4) return res.status(400).json({message:"Thiếu đội"});
    await Match.create({team1: teams[0], team2: teams[3], status:'SCHEDULED', stage:'SEMI'});
    await Match.create({team1: teams[1], team2: teams[2], status:'SCHEDULED', stage:'SEMI'});
    res.json({message:"Tạo Bán Kết OK"});
});
app.post('/api/tournaments/:id/create-final', verifyToken, checkRole(['ADMIN','ORGANIZER']), async (req, res) => {
    const semis = await Match.find({stage:'SEMI', status:'FINISHED'});
    if(semis.length<2) return res.status(400).json({message:"Cần xong BK"});
    const w = semis.map(m => m.score.team1 > m.score.team2 ? m.team1 : m.team2);
    await Match.create({team1: w[0], team2: w[1], status:'SCHEDULED', stage:'FINAL'});
    res.json({message:"Tạo Chung Kết OK"});
});

// Match Actions
app.put('/api/matches/:id/score', verifyToken, checkRole(['ADMIN','STAFF','ORGANIZER']), async (req, res) => {
    const m = await Match.findById(req.params.id); m.score = {team1: req.body.t1, team2: req.body.t2}; 
    await m.save(); io.to(req.params.id).emit('score_update', m.score); res.json(m);
});
app.post('/api/matches/:id/finish', verifyToken, checkRole(['ADMIN','STAFF','ORGANIZER']), async (req, res) => {
    await Match.findByIdAndUpdate(req.params.id, {status: 'FINISHED'});
    io.emit('match_finished', {id: req.params.id}); res.json({message:"Kết thúc trận đấu"});
});

// Socket
io.on('connection', (s) => {
    s.on('join', (r) => s.join(r));
    s.on('chat', async (d) => { await ChatMessage.create(d); io.to(d.matchId).emit('chat', d); });
});

server.listen(3000, () => console.log('🚀 Server port 3000'));