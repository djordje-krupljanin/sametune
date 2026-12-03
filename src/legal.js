// Privacy policy, terms of use, About page and FAQ.
// Written for a small, non-profit, open-source hobby project with users in the EU (GDPR).
// Who runs it and the contact details come from the settings file (OPERATOR_NAME etc.).
// Not legal advice: if SameTune grows, have someone with legal knowledge read this once.
import { config } from './config.js';
import { h } from './views.js';

export const LEGAL_UPDATED = '3 December 2026';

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
    <p>SameTune helps you find your musical soulmate: someone who listens to the same tunes as you.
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

    <h2>Data we use</h2>
    <p>The list of cities comes from <a href="https://www.geonames.org" target="_blank" rel="noopener">GeoNames</a>
      (CC BY 4.0). The genre names are Spotify's own, as collected by
      <a href="https://everynoise.com" target="_blank" rel="noopener">Every Noise at Once</a>.</p>

    <p><a href="/faq">FAQ</a> · <a href="/privacy">Privacy policy</a> · <a href="/terms">Terms of use</a></p>`);
}

export function privacy() {
  return page('Privacy policy', `
    <p>Short version: SameTune only stores what it needs to find your musical soulmate, shows other people as little as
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
    <p><strong>From you</strong>: the artists you listen to most, up to 5 top genres (if you add them), the closest big city to where you live (and its country),
      birth year, star sign, when you usually listen, since when you use Spotify, your favourite artist,
      the description of the soulmate you're looking for (if you fill it in), and your email address. You confirm it when you sign up; it's how you log in (with a link, no password) and, if you turn them on, where match emails go.</p>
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
      <li><strong>Your matches</strong> see: the city and country you live in, your age,
        what you have in common, and the match scores. They only see your Spotify username, name and profile link
        if <em>you</em> choose to share them, which is only possible after you both said "I'd like to connect". Then they can
        open your Spotify profile; what it shows depends on your Spotify privacy settings. You can stop sharing at any time,
        but they may already have seen it. SameTune has no chat or messages.</li>
      <li><strong>Nobody else</strong> sees your profile. Your email address is never shown to anyone.</li>
      <li><strong>The person running SameTune</strong> can see the database to run it. <strong>Moderators</strong> who help
        handle reports only see the open reports: the reported username, how often and why it was reported, and when.</li>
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

// Frequently asked questions: the practical "how do I…" answers, in plain words
export function faq() {
  const q = (question, answer) => `<details class="faq"><summary>${question}</summary><div>${answer}</div></details>`;
  return `<article class="card legal">
    <h1>FAQ</h1>
    <p class="muted">Short answers to common questions. Something missing? Email ${contact()}.</p>

    <h2>Your account</h2>
    ${q('How do I log in? There\'s no password.', `<p>Right: SameTune has no passwords. Go to <a href="/login">Log in</a>, enter your
      email address, and open the link we send you. Reading the email on another device, like your phone? Then type the
      6-digit code from the same email on the device you want to log in on. The link and the code work once, within
      30 minutes. You then stay logged in on that device for about six months, unless you log out.</p>`)}
    ${q('I didn\'t get the email with the link.', `<p>Look in your spam folder first. Links take a minute to arrive, and you can ask
      for a new one at most once a minute. Only the newest link works.</p>`)}
    ${q('Can I change my email address?', `<p>Not in the app yet. Email ${contact()} from your current address and tell us the new one.</p>`)}
    ${q('How do I delete my account?', `<p>Go to <a href="/profile">My profile</a> and scroll to the bottom: <strong>Delete my account</strong>.
      Your profile, artists and matches are removed right away. Copies in our backups disappear within
      ${config.backupKeepDays} days. If you want to come back later, just sign up again.</p>`)}
    ${q('How do I get a copy of my data?', `<p>Email ${contact()} from the address of your account and we'll send it to you.</p>`)}

    <h2>Spotify and the playlist</h2>
    ${q('Why do I have to create a playlist?', `<p>If you and a match both say yes, you can choose to share your Spotify username.
      So we have to be sure the Spotify account is really yours, and that nobody can sign up pretending to be you. Only the
      owner of a Spotify account can create playlists in it: when a playlist with the name we gave you shows up in your
      account, we know it's yours. We don't need your Spotify password and we don't log in to your Spotify account.</p>`)}
    ${q('Can I delete the playlist afterwards?', `<p>Yes. We only need it once, right when you paste the link.</p>`)}
    ${q('The playlist check doesn\'t work.', `<ul>
      <li>The playlist must be <strong>public</strong>: in Spotify, open it, tap ⋯ and choose "Make public" (or "Add to profile").</li>
      <li>Its name must contain the code we showed you, exactly. You can rename an existing playlist.</li>
      <li>Paste the link from ⋯ → Share → Copy link.</li></ul>`)}
    ${q('Can I connect a different Spotify account?', `<p>Each SameTune account has one Spotify account, and each Spotify account can only
      be used once. To switch, delete your SameTune account and sign up again with the other Spotify account.</p>`)}
    ${q('Is SameTune part of Spotify?', `<p>No. SameTune is an independent hobby project that uses Spotify's public developer
      tools. It is not affiliated with, endorsed or sponsored by Spotify.</p>`)}

    <h2>Matches</h2>
    ${q('Why don\'t I have any matches yet?', `<p>A match needs at least one artist you both listen to, and enough in common
      overall. With few people on SameTune that takes time. We look again whenever someone new joins, and we email you
      when there's someone (if you turned that on). Adding more artists and a few top genres raises your chances.</p>`)}
    ${q('How is the match score calculated?', `<p>Shared artists and genres count most, then where you live, age, when you listen,
      since when you use Spotify and star sign. You see the reasons on every match. The exact formula is open source: ${source()}.</p>`)}
    ${q('Who can see my profile?', `<p>Only people you're matched with, and only your city, country, age, what you have in common
      and the score. Never your email address. Your Spotify username is only shown if <em>you</em> choose to share it,
      after you both said "I'd like to connect". More in the <a href="/privacy">privacy policy</a>.</p>`)}
    ${q('How do I block or report someone?', `<p>Open <strong>Block or report</strong> on their match. Blocking is permanent and they
      aren't told; neither of you will see the other again. A report also goes to the people running SameTune.</p>`)}
    ${q('How do I stop the emails?', `<p>Untick "Email me when I get a possible match" on <a href="/profile">My profile</a>.
      You'll still see new matches on the site.</p>`)}
    ${q('What does SameTune cost?', `<p>Nothing. It's free and non-profit, with no ads and no tracking.</p>`)}
  </article>`;
}
