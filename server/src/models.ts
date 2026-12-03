import mongoose, { Schema } from 'mongoose'

const userSchema = new Schema({
  username: { type: String, required: true, unique: true, trim: true, minlength: 3, maxlength: 30 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  displayName: { type: String, default: '', maxlength: 50 },
  bio: { type: String, default: '', maxlength: 500 },
  avatarColor: { type: String, default: '#7c3aed' },
  preferences: {
    theme: { type: String, enum: ['dark', 'light'], default: 'dark' },
    fontSize: { type: Number, default: 14 },
    tabSize: { type: Number, default: 2 },
    wordWrap: { type: String, enum: ['off', 'on'], default: 'on' },
    autoRun: { type: Boolean, default: true },
    autoSave: { type: Boolean, default: true },
    editorLayout: { type: String, enum: ['beside', 'above', 'tabs'], default: 'beside' }
  }
}, { timestamps: true })

const projectSchema = new Schema({
  ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  slug: { type: String, required: true, unique: true, index: true },
  description: { type: String, default: '', maxlength: 1000 },
  html: { type: String, default: '' },
  css: { type: String, default: '' },
  javascript: { type: String, default: '' },
  visibility: { type: String, enum: ['public', 'private'], default: 'private', index: true },
  tags: { type: [String], default: [] },
  forkedFrom: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
  viewsCount: { type: Number, default: 0 },
  likesCount: { type: Number, default: 0 },
  forksCount: { type: Number, default: 0 }
}, { timestamps: true })

projectSchema.index({ visibility: 1, updatedAt: -1 })
projectSchema.index({ visibility: 1, viewsCount: -1 })
projectSchema.index({ tags: 1 })

const likeSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true }
}, { timestamps: true })
likeSchema.index({ userId: 1, projectId: 1 }, { unique: true })

export const User = mongoose.model('User', userSchema)
export const Project = mongoose.model('Project', projectSchema)
export const Like = mongoose.model('Like', likeSchema)
