import mongoose from 'mongoose'
import { app } from './app.js'

const port = Number(process.env.PORT) || 5000
const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/codespace'

mongoose.connect(mongoUri).then(() => {
  app.listen(port, () => console.log(`CodeSpace API listening on http://localhost:${port}`))
}).catch(error => {
  console.error('MongoDB connection failed:', error instanceof Error ? error.message : error)
  process.exit(1)
})
