const mongoose = require('mongoose');

const MatchSchema = new mongoose.Schema({
    team1: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' },
    team2: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' },
    startTime: Date,
    status: { type: String, enum: ['SCHEDULED', 'LIVE', 'FINISHED'], default: 'SCHEDULED' },
    score: {
        team1: { type: Number, default: 0 },
        team2: { type: Number, default: 0 }
    },
    events: [{ minute: Number, description: String }],
    
    // [MỚI] Giai đoạn thi đấu (Hỗ trợ vẽ sơ đồ)
    stage: { type: String, enum: ['GROUP', 'QUARTER', 'SEMI', 'FINAL'], default: 'GROUP' },
    winner: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' } 
});

module.exports = mongoose.model('Match', MatchSchema);