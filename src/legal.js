// Privacy policy, terms of use and About page.
// Written for a small, non-profit, open-source hobby project with users in the EU (GDPR).
// Who runs it and the contact details come from the settings file (OPERATOR_NAME etc.).
// Not legal advice: if SameTune grows, have someone with legal knowledge read this once.
import { config } from './config.js';
import { h } from './views.js';

export const LEGAL_UPDATED = '2 December 2026';

const missing = (what) => `<span class="missing">[${h(what)} not filled in yet]</span>`;
const operator = () => (config.operatorName ? h(config.operatorName) : missing('OPERATOR_NAME'));
const contact = () =>
  config.contactEmail
    ? `<a href="mailto:${h(config.contactEmail)}">${h(config.contactEmail)}</a>`
    : missing('CONTACT_EMAIL');
const source = () =>
  config.sourceUrl ? `<a href="${h(config.sourceUrl)}" target="_blank" rel="noopener">${h(config.sourceUrl)}</a>` : 'GitHub';

function page(title, body) {
  return `<article class="card legal">
    <h1>${h(title)}</h1>
    <p class="muted">Last updated: ${LEGAL_UPDATED}</p>
    ${body}
  </article>`;
}

export function about() {
  return page('About SameTune', `
    <p>SameTune helps you find people who listen to music the way you do: your "music twin".
      It's a <strong>free, non-profit hobby project</strong>, made for fun. No ads, no tracking, no selling of data.</p>
    <p>SameTune is <strong>open source</strong> (MIT license). Anyone can read how it works, including exactly how
      matches are calculated: ${source()}.</p>

    <h2>Who runs SameTune</h2>
    <p>${operator()}${config.operatorAddress ? `<br>${h(config.operatorAddress).replace(/\n/g, '<br>')}` : ''}<br>
      Email: ${contact()}</p>
    <p>SameTune is run privately, not by a company.</p>

    <h2>Spotify</h2>
    <p>SameTune uses the Spotify Web API to check that a Spotify username is yours (with a playlist you create), and to search for artists.
      It is not affiliated with, endorsed or sponsored by Spotify. Spotify is a trademark of Spotify AB.</p>

    <p><a href="/privacy">Privacy policy</a> · <a href="/terms">Terms of use</a></p>`);
}

export function privacy() {
  return page('Privacy policy', `
    <p>Short version: SameTune only stores what it needs to find your music twin, shows other people as little as
      possible, never sells anything, and you can delete everything with one click.</p>

    <h2>1. Who is responsible</h2>
    <p>SameTune is a private, non-commercial hobby project run by ${operator()}
      ${config.operatorAddress ? `(${h(config.operatorAddress).replace(/\n/g, ', ')})` : ''}.
      For anything about your data, email ${contact()}.</p>

    <h2>2. What we store</h2>
    <p><strong>From Spotify</strong>, when you connect your account with a playlist: your Spotify username, display name and
      the link to your profile. We read only the name and owner of that playlist, nothing else from your account.${config.spotifyLogin ? `
      If you use "Log in with Spotify" instead: also your profile picture and up to 50 of your top artists.
      The login key Spotify gives us is used once and not stored.` : ''}</p>
    <p><strong>From you</strong>: the artists you listen to most, up to 5 top genres (if you add them), the city and country you live in, the country of your Spotify account (if you enter it),
      birth year, star sign, when you usually listen, since when you use Spotify, your favourite artist,
      the description of the twin you're looking for, and your email address. You confirm it when you sign up; it's how you log in (with a link, no password) and, if you turn them on, where match emails go.</p>
    <p><strong>Created while you use SameTune</strong>: your matches and their scores, your answers to them
      ("I'd like to connect" / "Not interested"), whether you shared your Spotify username with a match, blocks and reports, when you confirmed your age and these terms,
      and whether you confirmed your email address.</p>
    <p><strong>Technical</strong>: to stop abuse, your IP address is kept in memory for a few minutes to count
      requests. It is not saved. There are no visitor logs and no analytics.</p>

    <h2>3. Why, and on what legal basis</h2>
    <ul>
      <li><strong>Finding and showing matches</strong>, including comparing your profile with others automatically:
        your <strong>consent</strong> (GDPR Art. 6(1)(a)), which you give when you sign up. You can withdraw it at any
        time by deleting your account.</li>
      <li><strong>Emails</strong> (a daily summary and "it's mutual" messages): your <strong>consent</strong>. Only if you
        turn them on and confirm your address. You can turn them off on your profile.</li>
      <li><strong>Safety</strong> (blocks, reports, bans, request limits): our <strong>legitimate interest</strong>
        (Art. 6(1)(f)) in keeping people safe and the service working.</li>
    </ul>

    <h2>4. Who sees what</h2>
    <ul>
      <li><strong>Your matches</strong> see: the city and country you live in, your Spotify account country, your age,
        what you have in common, and the match scores. They only see your Spotify username, name and profile link
        if <em>you</em> choose to share them, which is only possible after you both said "I'd like to connect". Then they can
        open your Spotify profile; what it shows depends on your Spotify privacy settings. You can stop sharing at any time,
        but they may already have seen it. SameTune has no chat or messages.</li>
      <li><strong>Nobody else</strong> sees your profile. Your email address is never shown to anyone.</li>
      <li><strong>The person running SameTune</strong> can see the database to run it and handle reports.</li>
      <li><strong>Service providers</strong> that process data for us:
        hosting: ${config.hostingProvider ? h(config.hostingProvider) : missing('HOSTING_PROVIDER')}${
          config.emailProvider ? `; email: ${h(config.emailProvider)}` : ''}.
        We only use providers that offer GDPR data processing agreements.</li>
      <li><strong>Spotify</strong>: we ask Spotify for the name and owner of the playlist you give us, and send it your artist searches (not who you are). Spotify's own privacy policy applies to your Spotify account.</li>
    </ul>
    <p>We never sell or share data for advertising.</p>

    <h2>5. How long we keep it</h2>
    <ul>
      <li>Your profile, artists and matches: until you delete your account. Deleting is immediate.</li>
      <li>Backups: up to ${config.backupKeepDays} days, then they are overwritten, so deleted data disappears from them too.</li>
      <li>Email confirmation links: 48 hours.</li>
      <li>Blocks, reports and bans: as long as SameTune runs, linked only to Spotify usernames. They are kept after an
        account is deleted so that a blocked or banned person can't simply sign up again to reach someone.</li>
    </ul>

    <h2>6. Automatic matching</h2>
    <p>Matches are calculated automatically from your profiles and top artists. The full method is public in the source code.
      It only decides who is suggested to whom; it has no legal or similarly significant effect on you.</p>

    <h2>7. Your rights</h2>
    <p>You can ask for a copy of your data, have it corrected (or edit it yourself on "My profile"), have it deleted
      (or use "Delete my account"), restrict or object to its use, get it in a machine-readable form, and withdraw your
      consent at any time. Email ${contact()}; we'll answer within a month.</p>
    <p>You can also complain to a data protection authority, for example the one in your country
      (<a href="https://www.edpb.europa.eu/about-edpb/about-edpb/members_en" target="_blank" rel="noopener">list of EU authorities</a>).</p>

    <h2>8. Cookies</h2>
    <p>SameTune uses one cookie, <code>mt_session</code>, to keep you logged in (for up to 30 days). It is strictly
      necessary, so no cookie banner is needed. There are no tracking or advertising cookies.</p>

    <h2>9. Age</h2>
    <p>You must be at least ${config.minAge} to use SameTune. Under-18s are only ever matched with other under-18s, and the
      younger someone is, the smaller the allowed age gap. If you think someone below the minimum age is using
      SameTune, please report them or email us.</p>

    <h2>10. Changes</h2>
    <p>If this policy changes, the new version is published here with a new date.</p>`);
}

export function terms() {
  return page('Terms of use', `
    <p>Short version: SameTune is free and made for fun. Be honest, be kind, and stay safe when you get in touch with people.</p>

    <h2>1. What SameTune is</h2>
    <p>SameTune is a free, non-profit, open-source hobby project that suggests people with a similar music taste.
      It's run by ${operator()} in their free time. It is not affiliated with Spotify.</p>

    <h2>2. Who can use it</h2>
    <ul>
      <li>You must be at least ${config.minAge} years old.</li>
      <li>Use your own Spotify account, one SameTune account per person.</li>
      <li>Give true information, especially your age: the age rules exist to protect people.</li>
    </ul>

    <h2>3. Be decent</h2>
    <p>Not allowed on or through SameTune:</p>
    <ul>
      <li>harassment, threats, hate or discrimination</li>
      <li>spam, advertising or selling things</li>
      <li>fake accounts or pretending to be someone else</li>
      <li>adults trying to contact minors, or anything sexual involving minors</li>
      <li>anything illegal</li>
      <li>contacting someone again after they blocked you or said "not interested"</li>
    </ul>

    <h2>4. Getting in touch with people</h2>
    <p>SameTune only suggests people. Any contact happens outside SameTune (for example on Spotify), and you decide
      what you share. You are responsible for your own contact with others. Some tips:</p>
    <ul>
      <li>Check your Spotify privacy settings before connecting, since a match can then see your Spotify profile.</li>
      <li>Don't share your address, phone number or other personal details too soon.</li>
      <li>If you meet someone, meet in a public place and tell a friend.</li>
      <li>Block or report anyone who makes you uncomfortable: every match card has "Block or report".</li>
    </ul>

    <h2>5. Moderation</h2>
    <p>We may remove matches, delete accounts and block Spotify usernames that break these terms, without warning
      when needed to protect others.</p>

    <h2>6. Your data</h2>
    <p>Your data stays yours. It's only used to run SameTune, as explained in the <a href="/privacy">privacy policy</a>.
      You can delete your account at any time on "My profile".</p>

    <h2>7. No guarantees</h2>
    <p>SameTune is free and provided "as is". There's no guarantee that you'll find a match, that matches are accurate,
      or that the service is always available. It may change, pause or stop at any time; if it stops, all data will be deleted.
      As far as the law allows, the person running SameTune is not liable for damage resulting from its use, except in
      cases of intent or gross negligence, or where the law doesn't allow limiting liability.</p>

    <h2>8. Changes</h2>
    <p>These terms may change. The current version is always on this page; important changes will be shown on the site.</p>

    <h2>9. Law</h2>
    <p>These terms are governed by the law of ${config.operatorCountry ? h(config.operatorCountry) : 'the country where the operator lives'}.
      This doesn't take away any consumer protection you have under the law of the country you live in.</p>

    <h2>10. Contact</h2>
    <p>Questions or problems: ${contact()}.</p>`);
}
