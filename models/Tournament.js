const mongoose = require('mongoose');

const TournamentSchema = new mongoose.Schema({
    name: { type: String, required: true },
    sportType: { type: String, default: 'Bóng Đá' },
    maxTeams: { type: Number, default: 8 }, 
    status: { type: String, enum: ['OPEN', 'ONGOING', 'FINISHED'], default: 'OPEN' }, // OPEN: Đang nhận đăng ký
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Tournament', TournamentSchema);