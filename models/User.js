const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const UserSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    fullName: String,
    role: { 
        type: String, 
        enum: ['ADMIN', 'ORGANIZER', 'STAFF', 'COACH', 'ATHLETE', 'VIEWER'], 
        default: 'VIEWER' 
    },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' }, 
    isStarter: { type: Boolean, default: false } 
});

// --- SỬA LỖI TẠI ĐÂY ---
// Loại bỏ 'next', chỉ dùng async function
UserSchema.pre('save', async function() {
    // Nếu password chưa bị sửa đổi thì bỏ qua
    if (!this.isModified('password')) return;
    
    // Hash password (Chỉ hash 1 lần tại đây)
    this.password = await bcrypt.hash(this.password, 10);
});

module.exports = mongoose.model('User', UserSchema);