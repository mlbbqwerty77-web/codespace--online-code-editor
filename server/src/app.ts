import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import rateLimit from 'express-rate-limit'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { User, Project, Like } from './models.js'

export const app = express()
app.set('trust proxy', 1)
app.use(helmet())
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }))
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 100 })

type AuthedRequest = express.Request & { userId?: string }
const auth = (req: AuthedRequest, res: express.Response, next: express.NextFunction) => {
  const token = req.cookies?.token
  if (!token) return res.status(401).json({ success: false, error: 'Authentication required' })
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'development-secret') as { sub: string }
    req.userId = payload.sub
    next()
  } catch {
    res.status(401).json({ success: false, error: 'Invalid or expired session' })
  }
}

const issueToken = (res: express.Response, userId: string) => {
  const token = jwt.sign({ sub: userId }, process.env.JWT_SECRET || 'development-secret', { expiresIn: '7d' })
  res.cookie('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  })
}

const registerSchema = z.object({
  username: z.string().trim().min(3).max(30),
  email: z.email(),
  password: z.string().min(8).max(72),
  confirmPassword: z.string()
}).refine(v => v.password === v.confirmPassword, { message: 'Passwords do not match' })

app.get('/api/health', (_req, res) => res.json({ success: true, data: { status: 'ok' } }))

app.post('/api/auth/register', authLimiter, async (req, res, next) => {
  try {
    const v = registerSchema.parse(req.body)
    if (await User.exists({ $or: [{ username: v.username }, { email: v.email }] })) {
      return res.status(409).json({ success: false, error: 'Username or email already exists' })
    }
    const user = await User.create({ username: v.username, email: v.email, passwordHash: await bcrypt.hash(v.password, 12), displayName: v.username })
    issueToken(res, String(user._id))
    res.status(201).json({ success: true, data: { id: user._id, username: user.username, email: user.email, displayName: user.displayName } })
  } catch (error) { next(error) }
})

app.post('/api/auth/login', authLimiter, async (req, res, next) => {
  try {
    const v = z.object({ email: z.email(), password: z.string() }).parse(req.body)
    const user = await User.findOne({ email: v.email }).select('+passwordHash')
    if (!user || !await bcrypt.compare(v.password, user.passwordHash)) return res.status(401).json({ success: false, error: 'Invalid email or password' })
    issueToken(res, String(user._id))
    res.json({ success: true, data: { id: user._id, username: user.username, email: user.email, displayName: user.displayName } })
  } catch (error) { next(error) }
})
app.post('/api/auth/logout', (_req, res) => { res.clearCookie('token'); res.json({ success: true, data: null }) })
app.get('/api/auth/me', auth, async (req: AuthedRequest, res, next) => {
  try {
    const user = await User.findById(req.userId)
    res.json({ success: true, data: user })
  } catch (error) { next(error) }
})

app.get('/api/users/me', auth, async (req: AuthedRequest, res, next) => {
  try { res.json({ success: true, data: await User.findById(req.userId) }) } catch (error) { next(error) }
})

app.patch('/api/users/me', auth, async (req: AuthedRequest, res, next) => {
  try {
    const v = z.object({ username: z.string().trim().min(3).max(30).optional(), displayName: z.string().max(50).optional(), bio: z.string().max(500).optional() }).parse(req.body)
    res.json({ success: true, data: await User.findByIdAndUpdate(req.userId, v, { new: true, runValidators: true }) })
  } catch (error) { next(error) }
})
app.patch('/api/users/me/preferences', auth, async (req: AuthedRequest, res, next) => {
  try {
    const v = z.object({ theme: z.enum(['dark', 'light']).optional(), fontSize: z.number().min(10).max(24).optional(), tabSize: z.number().min(2).max(8).optional(), wordWrap: z.enum(['off', 'on']).optional(), autoRun: z.boolean().optional(), autoSave: z.boolean().optional(), editorLayout: z.enum(['beside', 'above', 'tabs']).optional() }).parse(req.body)
    const user = await User.findById(req.userId)
    if (!user) return res.status(404).json({ success: false, error: 'User not found' })
    const updates = Object.fromEntries(Object.entries(v).map(([key, value]) => [`preferences.${key}`, value]))
    await user.updateOne({ $set: updates })
    await user.save()
    await user.save()
    res.json({ success: true, data: user.preferences })
  } catch (error) { next(error) }
})

const projectSchema = z.object({
  title: z.string().trim().min(1).max(120).default('Untitled Project'),
  description: z.string().max(1000).optional(),
  html: z.string().optional(),
  css: z.string().optional(),
  javascript: z.string().optional(),
  visibility: z.enum(['public', 'private']).optional(),
  tags: z.array(z.string().max(30)).max(10).optional()
})
const slugify = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project'

app.post('/api/projects', auth, async (req: AuthedRequest, res, next) => {
  try {
    const v = projectSchema.parse(req.body)
    const base = slugify(v.title)
    let slug = base
    let n = 1
    while (await Project.exists({ slug })) slug = `${base}-${n++}`
    const project = await Project.create({ ...v, ownerId: req.userId, slug })
    res.status(201).json({ success: true, data: project })
  } catch (error) { next(error) }
})
app.get('/api/projects', auth, async (req: AuthedRequest, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20))
    const query: Record<string, unknown> = { ownerId: req.userId }
    if (req.query.visibility === 'public' || req.query.visibility === 'private') query.visibility = req.query.visibility
    if (req.query.search) query.title = { $regex: String(req.query.search), $options: 'i' }
    const [projects, total] = await Promise.all([Project.find(query).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit), Project.countDocuments(query)])
    res.json({ success: true, data: { projects, page, limit, total } })
  } catch (error) { next(error) }
})
app.get('/api/projects/:id', auth, async (req: AuthedRequest, res, next) => {
  try {
    const project = await Project.findOne({ _id: req.params.id, ownerId: req.userId })
    if (!project) return res.status(404).json({ success: false, error: 'Project not found' })
    res.json({ success: true, data: project })
  } catch (error) { next(error) }
})
app.patch('/api/projects/:id', auth, async (req: AuthedRequest, res, next) => {
  try {
    const v = projectSchema.partial().parse(req.body)
    const project = await Project.findOneAndUpdate({ _id: req.params.id, ownerId: req.userId }, v, { new: true, runValidators: true })
    if (!project) return res.status(404).json({ success: false, error: 'Project not found' })
    res.json({ success: true, data: project })
  } catch (error) { next(error) }
})
app.delete('/api/projects/:id', auth, async (req: AuthedRequest, res, next) => {
  try {
    const project = await Project.findOneAndDelete({ _id: req.params.id, ownerId: req.userId })
    if (!project) return res.status(404).json({ success: false, error: 'Project not found' })
    res.json({ success: true, data: null })
  } catch (error) { next(error) }
})
app.post('/api/projects/:id/duplicate', auth, async (req: AuthedRequest, res, next) => {
  try {
    const source = await Project.findOne({ _id: req.params.id, ownerId: req.userId })
    if (!source) return res.status(404).json({ success: false, error: 'Project not found' })
    const copy = await Project.create({ ownerId: req.userId, title: `${source.title} Copy`, slug: `${slugify(source.title)}-copy-${Date.now()}`, description: source.description, html: source.html, css: source.css, javascript: source.javascript, visibility: 'private', tags: source.tags })
    res.status(201).json({ success: true, data: copy })
  } catch (error) { next(error) }
})
app.post('/api/projects/:id/fork', auth, async (req: AuthedRequest, res, next) => {
  try {
    const source = await Project.findById(req.params.id)
    if (!source || (source.visibility !== 'public' && String(source.ownerId) !== req.userId)) return res.status(404).json({ success: false, error: 'Project not found' })
    const copy = await Project.create({ ownerId: req.userId, title: `${source.title} Fork`, slug: `${slugify(source.title)}-fork-${Date.now()}`, description: source.description, html: source.html, css: source.css, javascript: source.javascript, visibility: 'private', tags: source.tags, forkedFrom: source._id })
    await Project.findByIdAndUpdate(source._id, { $inc: { forksCount: 1 } })
    res.status(201).json({ success: true, data: copy })
  } catch (error) { next(error) }
})

app.get('/api/public/projects', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20))
    const query: Record<string, unknown> = { visibility: 'public' }
    if (req.query.search) query.title = { $regex: String(req.query.search), $options: 'i' }
    if (req.query.tag) query.tags = req.query.tag
    const sort: Record<string, 1 | -1> = req.query.sort === 'mostViewed'
      ? { viewsCount: -1 }
      : req.query.sort === 'mostLiked'
        ? { likesCount: -1 }
        : { createdAt: -1 }
    const [projects, total] = await Promise.all([Project.find(query).populate('ownerId', 'username displayName avatarColor').sort(sort).skip((page - 1) * limit).limit(limit), Project.countDocuments(query)])
    res.json({ success: true, data: { projects, page, limit, total } })
  } catch (error) { next(error) }
})
app.get('/api/public/projects/:slug', async (req, res, next) => {
  try {
    const project = await Project.findOne({ slug: req.params.slug, visibility: 'public' }).populate('ownerId', 'username displayName avatarColor')
    if (!project) return res.status(404).json({ success: false, error: 'Project not found' })
    res.json({ success: true, data: project })
  } catch (error) { next(error) }
})
app.post('/api/public/projects/:slug/view', async (req, res, next) => {
  try {
    const project = await Project.findOneAndUpdate({ slug: req.params.slug, visibility: 'public' }, { $inc: { viewsCount: 1 } }, { new: true })
    if (!project) return res.status(404).json({ success: false, error: 'Project not found' })
    res.json({ success: true, data: { viewsCount: project.viewsCount } })
  } catch (error) { next(error) }
})

app.post('/api/projects/:id/like', auth, async (req: AuthedRequest, res, next) => {
  try {
    const project = await Project.findOne({ _id: req.params.id, visibility: 'public' })
    if (!project) return res.status(404).json({ success: false, error: 'Project not found' })
    try {
      await Like.create({ userId: req.userId, projectId: project._id })
      await Project.findByIdAndUpdate(project._id, { $inc: { likesCount: 1 } })
      res.json({ success: true, data: { liked: true } })
    } catch {
      res.status(409).json({ success: false, error: 'Project already liked' })
    }
  } catch (error) { next(error) }
})
app.delete('/api/projects/:id/like', auth, async (req: AuthedRequest, res, next) => {
  try {
    const removed = await Like.findOneAndDelete({ userId: req.userId, projectId: req.params.id })
    if (removed) await Project.findByIdAndUpdate(req.params.id, { $inc: { likesCount: -1 } })
    res.json({ success: true, data: { liked: false } })
  } catch (error) { next(error) }
})

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof z.ZodError) return res.status(400).json({ success: false, error: 'Invalid request', details: error.issues })
  console.error(error)
  res.status(500).json({ success: false, error: 'Internal server error' })
})
