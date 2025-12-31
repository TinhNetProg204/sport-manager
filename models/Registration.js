const mongoose = require('mongoose');

const RegistrationSchema = new mongoose.Schema({
    tournamentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tournament' },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' },
    coachId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // Ai đăng ký
    registeredAt: { type: Date, default: Date.now },
    status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' }
});

module.exports = mongoose.model('Registration', RegistrationSchema);