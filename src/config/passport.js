const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const FacebookStrategy = require('passport-facebook').Strategy;
const { User } = require('../models');
require('dotenv').config();

// Find-or-create pattern shared by both social strategies.
async function findOrCreateSocialUser({ provider, providerId, email, name }) {
  const providerField = provider === 'google' ? 'google_id' : 'facebook_id';

  let user = await User.findOne({ where: { [providerField]: providerId } });
  if (user) return user;

  // If a local/other-provider account already exists with this email, link it.
  if (email) {
    user = await User.findOne({ where: { email } });
    if (user) {
      user[providerField] = providerId;
      await user.save();
      return user;
    }
  }

  user = await User.create({
    name: name || 'Unknown',
    email: email || `${provider}_${providerId}@no-email.local`,
    [providerField]: providerId,
    role: 'user',
    password_hash: null
  });
  return user;
}

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  passport.use(new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: process.env.GOOGLE_CALLBACK_URL
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const user = await findOrCreateSocialUser({
          provider: 'google',
          providerId: profile.id,
          email: profile.emails && profile.emails[0] && profile.emails[0].value,
          name: profile.displayName
        });
        done(null, user);
      } catch (err) {
        done(err);
      }
    }
  ));
}

if (process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET) {
  passport.use(new FacebookStrategy(
    {
      clientID: process.env.FACEBOOK_APP_ID,
      clientSecret: process.env.FACEBOOK_APP_SECRET,
      callbackURL: process.env.FACEBOOK_CALLBACK_URL,
      profileFields: ['id', 'displayName', 'emails']
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const user = await findOrCreateSocialUser({
          provider: 'facebook',
          providerId: profile.id,
          email: profile.emails && profile.emails[0] && profile.emails[0].value,
          name: profile.displayName
        });
        done(null, user);
      } catch (err) {
        done(err);
      }
    }
  ));
}

module.exports = passport;
