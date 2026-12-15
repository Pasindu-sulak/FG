import { SignJWT, jwtVerify } from 'jose'
import {
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
  createHash,
} from 'node:crypto'
import { promisify } from 'node:util'
import nodemailer from 'nodemailer'
import { z } from 'zod'
import { check, contact, Problem } from './db.js'
const email = z.string().trim().toLowerCase().email().max(254)
export const credentials = z.object({ email, password: z.string().min(10).max(128) })
function key() {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 32) throw Error('Set a strong JWT_SECRET')
  return new TextEncoder().encode(secret)
}
export async function hash(password, salt = randomBytes(16).toString('hex')) {
  const bytes = await promisify(scrypt)(password, salt, 64, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 160 * 1024 * 1024,
  })
  return salt + '.' + bytes.toString('hex')
}
export async function authenticate(d, request) {
  const token = request.headers
    .get('authorization')
    ?.match(/^Bearer (.+)$/)?.[1]
  const secret = key()
  const { payload } = await jwtVerify(token || '', secret, {
    issuer: 'fuelgo',
    audience: 'mobile',
    algorithms: ['HS256'],
  }).catch(() => {
    throw new Problem('Please sign in again.', 401)
  })
  const user = await d.users.findOne({
    _id: payload.sub,
    version: payload.version,
    disabled: { $ne: true },
  })
  check(user, 'Session expired. Sign in again.', 401)
  return user
}
const digest = (x) => createHash('sha256').update(x).digest('hex')
export async function limit(d, identity, max) {
  const bucket = Math.floor(Date.now() / 600000)
  const entry = await d.limits.findOneAndUpdate(
    { _id: digest(identity) + bucket },
    {
      $inc: { count: 1 },
      $setOnInsert: { expires: new Date((bucket + 1) * 600000) },
    },
    { upsert: true, returnDocument: 'after' },
  )
  check(entry.count <= max, 'Too many requests. Try again in ten minutes.', 429)
}
export async function auth(d, path, b) {
  const mail = email.parse(b.email)
  await limit(d, path + mail, path === 'forgot' ? 3 : 10)
  if (path === 'forgot') {
    check(
      process.env.SMTP_URL && process.env.MAIL_FROM,
      'Password recovery requires email setup.',
      503,
    )
    const code = randomBytes(8).toString('hex')
    const result = await d.users.updateOne(
      { email: mail },
      { $set: { reset: digest(code), expires: new Date(Date.now() + 900000) } },
    )
    if (result.matchedCount)
      await nodemailer
        .createTransport(process.env.SMTP_URL)
        .sendMail({
          from: process.env.MAIL_FROM,
          to: mail,
          subject: 'Reset your FuelGo password',
          text: 'Use this code within 15 minutes: ' + code,
        })
    return {}
  }
  const { password } = credentials.parse(b)
  if (path === 'reset') {
    const result = await d.users.updateOne(
      {
        email: mail,
        reset: digest(z.string().length(16).parse(b.code)),
        expires: { $gt: new Date() },
      },
      {
        $set: { hash: await hash(password) },
        $inc: { version: 1 },
        $unset: { reset: '', expires: '', pushToken: '' },
      },
    )
    check(result.matchedCount, 'Invalid or expired code.', 400)
    return {}
  }
  let u
  if (path === 'register') {
    check(b.agree === true, 'Please accept the service terms.', 400)
    u = {
      _id: randomUUID(),
      ...contact.parse(b),
      email: mail,
      role: 'customer',
      hash: await hash(password),
      version: 1,
      consentAt: new Date(),
    }
    await d.users.insertOne(u)
  } else {
    u = await d.users.findOne({ email: mail })
    const attempt = await hash(password, u?.hash.split('.')[0])
    check(
      u &&
        !u.disabled &&
        timingSafeEqual(Buffer.from(attempt), Buffer.from(u.hash)),
      'Invalid email or password.',
      401,
    )
  }
  const token = await new SignJWT({ version: u.version })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(u._id)
    .setIssuedAt()
    .setIssuer('fuelgo')
    .setAudience('mobile')
    .setExpirationTime('7d')
    .sign(key())
  return { token }
}
