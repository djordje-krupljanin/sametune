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
      It's a <strong>free, non-profit hobby project</strong>. No ads, no tracking, and we never sell data.</p>
    <p>SameTune is <strong>open source</strong> (MIT license). Anyone can read the code, including exactly how
      matches are calculated: ${source()}.</p>

    <h2>Who runs SameTune</h2>
    <p>${operator()}${config.operatorAddress ? `<br>${h(config.operatorAddress).replace(/\n/g, '<br>')}` : ''}<br>
      Email: ${contact()}</p>
    <p>SameTune is run by a private person, not a company.</p>

    <h2>Spotify</h2>
    <p>SameTune uses Spotify's public developer tools to check that a Spotify account is yours (with a playlist you create)
      and to search for artists. It is not part of Spotify, and Spotify doesn't endorse or sponsor it.
      Spotify is a trademark of Spotify AB.</p>

    <h2>Data we use</h2>
    <p>The list of cities comes from <a href="https://www.geonames.org" target="_blank" rel="noopener">GeoNames</a>
      (CC BY 4.0). The genre names are Spotify's own, as collected by
      <a href="https://everynoise.com" target="_blank" rel="noopener">Every Noise at Once</a>.</p>

    <p><a href="/faq">FAQ</a> · <a href="/privacy">Privacy policy</a> · <a href="/terms">Terms of use</a></p>`);
}

export function privacy() {
  return page('Privacy policy', `
    <p>In short: SameTune only stores what it needs to find matches, shows others as little as possible, never sells
      anything, and you can delete everything with one click.</p>

    <h2>1. Who is responsible</h2>
    <p>SameTune is a private, non-commercial hobby project run by ${operator()}
      ${config.operatorAddress ? `(${h(config.operatorAddress).replace(/\n/g, ', ')})` : ''}.
      For anything about your data, email ${contact()}.</p>

    <h2>2. What we store</h2>
    <p>In the order you meet it:</p>
    <ul>
      <li><strong>Wrapped screenshots</strong>: if you pick screenshots to fill in your profile, they are read on your own
        device and are <strong>never uploaded</strong>. Only what ends up in the form (artist names, genre, city, age and
        so on) reaches us, like anything you type yourself.</li>
      <li><strong>Before you save</strong>: you can see your possible matches without an account. What you entered is
        then only used to calculate them, and isn't stored. When you save your profile with your email, it waits with
        the login email for up to 30 minutes and is stored once you use the link or code. If you don't, it's deleted.</li>
      <li><strong>From you</strong>: your email address, your artists, 1 to 5 top genres, the closest big city to
        where you live (and its country), birth year, star sign, when you usually listen, since when you use Spotify,
        your favourite artist, and the soulmate you describe (optional). Your email address is how you log in, and where
        match emails go if you turn them on.</li>
      <li><strong>From Spotify</strong>, when you verify your account with a playlist: your Spotify username, display name
        and profile link. We only read the playlist's name and owner, nothing else from your account.${config.spotifyLogin ? `
        If you use "Log in with Spotify" instead: also your profile picture and up to 50 of your top artists.
        The login key Spotify gives us is used once and not stored.` : ''}</li>
      <li><strong>Created while you use SameTune</strong>: your matches and their scores, your answers ("I'd like to
        connect" / "Not interested"), whether you shared your Spotify username with a match, blocks and reports,
        feedback you send us (with the date and your account, so we can understand it and reply), and when you accepted
        these terms.</li>
      <li><strong>Technical</strong>: to stop abuse, your IP address is kept in memory for a few minutes to count
        requests. It is never saved. There are no visitor logs and no analytics.</li>
    </ul>

    <h2>3. Why, and on what legal basis</h2>
    <ul>
      <li><strong>Finding and showing matches</strong>, which means comparing your profile with others automatically:
        your <strong>consent</strong> (GDPR Art. 6(1)(a)), given when you tick the box on the profile form. You can withdraw it at any time by
        deleting your account.</li>
      <li><strong>Match emails</strong> (a daily summary and "it's mutual"): your <strong>consent</strong>. Only if you turn
        them on. You can turn them off on your profile.</li>
      <li><strong>Safety</strong> (blocks, reports, bans, request limits): our <strong>legitimate interest</strong>
        (Art. 6(1)(f)) in keeping people safe and the site working.</li>
    </ul>

    <h2>4. Who sees what</h2>
    <ul>
      <li><strong>Your matches</strong> see your city and country, your age, what you have in common, the scores, and
        whether you verified your Spotify account. This includes visitors who are trying SameTune before they save a
        profile.
        They only see your Spotify username, name and profile link if <em>you</em> choose to share them, and only after
        you both said "I'd like to connect". What your Spotify profile shows depends on your Spotify privacy settings.
        You can stop sharing at any time, but they may already have seen it. There's no chat on SameTune.</li>
      <li><strong>Nobody else</strong> sees your profile. Your email address is never shown to anyone.</li>
      <li><strong>The person running SameTune</strong> can see the database, to run the site. <strong>Moderators</strong>
        only see open reports: the reported username, how often and why it was reported, and when.</li>
      <li><strong>Service providers</strong> that handle data for us:
        hosting: ${config.hostingProvider ? h(config.hostingProvider) : missing('HOSTING_PROVIDER')}${
          config.emailProvider ? `; email: ${h(config.emailProvider)}` : ''}.
        We only use providers that offer GDPR data processing agreements.</li>
      <li><strong>Spotify</strong>: we ask Spotify for the name and owner of the playlist you give us, and send it your
        artist searches (not who you are). Spotify's own privacy policy covers your Spotify account.</li>
    </ul>
    <p>We never sell data or share it for advertising.</p>

    <h2>5. How long we keep it</h2>
    <ul>
      <li>Your profile, artists, matches and feedback: until you delete your account. Deleting happens right away.</li>
      <li>Backups: up to ${config.backupKeepDays} days. Then they're overwritten, so deleted data disappears from them too.</li>
      <li>Login links and codes, and a profile waiting to be saved with them: 30 minutes.</li>
      <li>When we sent login emails to an address, stored only as a scrambled (hashed) form of the address, so nobody
        can flood someone's inbox: 24 hours.</li>
      <li>If you never verify your Spotify account, other people stop seeing you after 14 days. Your account stays until
        you delete it.</li>
      <li>Blocks, reports and bans: as long as SameTune runs, linked only to Spotify usernames (or to the account
        number, for accounts that hadn't verified Spotify yet). They stay after an account is
        deleted, so a blocked or banned person can't just sign up again to reach someone.</li>
    </ul>

    <h2>6. Automatic matching</h2>
    <p>Matches are calculated automatically from your profile and artists. The full method is public in the source code.
      It only decides who is suggested to whom. It has no legal or similarly important effect on you.</p>

    <h2>7. Your rights</h2>
    <p>You can ask for a copy of your data, have it corrected (or edit it yourself on "My profile"), have it deleted (or use
      "Delete my account"), limit or object to its use, get it in a machine-readable form, and withdraw your consent at any
      time. Email ${contact()}; we'll answer within a month.</p>
    <p>You can also complain to a data protection authority, for example the one in your country
      (<a href="https://www.edpb.europa.eu/about-edpb/about-edpb/members_en" target="_blank" rel="noopener">list of EU authorities</a>).</p>

    <h2>8. Cookies</h2>
    <p>SameTune uses one cookie, <code>mt_session</code>, to keep you logged in (for up to 6 months). It's strictly
      necessary, so there's no cookie banner. No tracking or advertising cookies.</p>

    <h2>9. Age</h2>
    <p>You must be at least ${config.minAge} to use SameTune. Under-18s are only matched with other under-18s, and the
      younger someone is, the smaller the allowed age gap. If you think someone is too young, report them or email us.</p>

    <h2>10. Changes</h2>
    <p>If this policy changes, the new version is posted here with a new date.</p>`);
}

export function terms() {
  return page('Terms of use', `
    <p>In short: SameTune is free and made for fun. Be honest, be kind, and stay safe when you contact people.</p>

    <h2>1. What SameTune is</h2>
    <p>SameTune is a free, non-profit, open-source hobby project that suggests people with a similar taste in music.
      ${operator()} runs it in their free time. It is not part of Spotify.</p>

    <h2>2. Who can use it</h2>
    <ul>
      <li>You must be at least ${config.minAge} years old.</li>
      <li>Use your own Spotify account. One SameTune account per person.</li>
      <li>Give true information, especially your age: the age rules are there to protect people.</li>
    </ul>

    <h2>3. Be decent</h2>
    <p>Not allowed on or through SameTune:</p>
    <ul>
      <li>harassment, threats, hate or discrimination</li>
      <li>spam, ads or selling things</li>
      <li>fake accounts, or pretending to be someone else</li>
      <li>adults trying to contact minors, or anything sexual involving minors</li>
      <li>anything illegal</li>
      <li>contacting someone again after they blocked you or said "not interested"</li>
    </ul>

    <h2>4. Contacting people</h2>
    <p>SameTune only suggests people. Any contact happens outside SameTune (for example on Spotify), and you decide what you
      share. You're responsible for your own contact with others. Some tips:</p>
    <ul>
      <li>Check your Spotify privacy settings before you share your username: a match can then see your Spotify profile.</li>
      <li>Don't share your address, phone number or other personal details too soon.</li>
      <li>If you meet someone, meet in a public place and tell a friend.</li>
      <li>Block or report anyone who makes you uncomfortable: every match has "Block or report".</li>
    </ul>

    <h2>5. Moderation</h2>
    <p>We may remove matches, delete accounts and block Spotify usernames that break these terms, without warning if
      needed to protect others.</p>

    <h2>6. Your data</h2>
    <p>Your data stays yours. It's only used to run SameTune, as the <a href="/privacy">privacy policy</a> explains.
      You can delete your account at any time on "My profile".</p>

    <h2>7. No guarantees</h2>
    <p>SameTune is free and provided "as is". We can't promise you'll find a match, that matches are accurate, or that the
      site is always up. It may change, pause or stop at any time; if it stops, all data is deleted.
      As far as the law allows, the person running SameTune is not liable for damage from using it, except for intent or
      gross negligence, or where the law doesn't allow limiting liability.</p>

    <h2>8. Changes</h2>
    <p>These terms may change. The current version is always on this page, and important changes are announced on the site.</p>

    <h2>9. Law</h2>
    <p>These terms fall under the law of ${config.operatorCountry ? h(config.operatorCountry) : 'the country where the operator lives'}.
      This doesn't take away any consumer protection you have where you live.</p>

    <h2>10. Contact</h2>
    <p>Questions or problems: ${contact()}.</p>`);
}

// Frequently asked questions: the practical "how do I…" answers, in plain words
export function faq() {
  const q = (question, answer) => `<details class="faq"><summary>${question}</summary><div>${answer}</div></details>`;
  return `<article class="card legal faq-page">
    <h1>FAQ</h1>
    <p class="muted">Short answers to common questions. Something missing? Email ${contact()}.</p>

    <h2>Your account</h2>
    ${q('Which fields do I have to fill in?', `<p>The ones with a <strong>*</strong>: your city, birth year, star sign,
      top genres and at least 3 artists. Everything else is optional, but the more you fill in, the more accurate your
      soulmate. Describing a soulmate is optional too; if you do, their city, age and star sign are
      needed.</p>`)}
    ${q('Do I need an account?', `<p>Not to look around. <a href="/start">Fill in your profile</a> (your Wrapped screenshots
      do most of it) and you see your possible matches right away. Nothing is stored. To keep your profile, be found by
      others and hear about new matches, save it with your email: we send you a link and a 6-digit code, and your profile
      is saved once you use one of them.</p>`)}
    ${q('How do I log in without a password?', `<p>Go to <a href="/login">Log in</a> and enter your email address. We email you
      a link and a 6-digit code. Reading the email on the same device? Open the link. On another device, like your phone?
      Type the code where you asked for it. Both work once, for 30 minutes. You then stay logged in on that device for
      about 6 months, unless you log out.</p>`)}
    ${q('I didn\'t get the email.', `<p>Check your spam folder first. The email can take a minute. You can ask for a new one
      once a minute, up to 3 an hour; only the code in the newest email works.</p>`)}
    ${q('Can I change my email address?', `<p>Not in the app yet. Email ${contact()} from your current address and tell us the new one.</p>`)}
    ${q('How do I delete my account?', `<p>Go to <a href="/profile">My profile</a> and scroll down to <strong>Delete my account</strong>.
      Your profile, artists and matches are removed right away, and from our backups within ${config.backupKeepDays} days.
      You can always sign up again later.</p>`)}
    ${q('How do I get a copy of my data?', `<p>Email ${contact()} from your account's address and we'll send it to you.</p>`)}

    <h2>Wrapped screenshots</h2>
    ${q('How does "Fill this in from Spotify Wrapped" work?', `<p>It's the first thing on <a href="/start">Find your
      matches</a>. Pick two screenshots: your Wrapped summary (top artists and top genre) and your Audio Twin. Your device
      reads the text on them and fills in the form: the summary fills in "About you", the Audio Twin fills in "Your
      soulmate". Check the result and add what's missing, like your own city and age. Artists we couldn't find, you can
      add with the search.</p>`)}
    ${q('Are my screenshots uploaded?', `<p>No. They are read in your browser and never leave your device. The first time,
      your device downloads the text reader (about 8 MB) from SameTune itself.</p>`)}
    ${q('It didn\'t read my screenshot.', `<p>Use the original screenshot of the Wrapped summary or the Audio Twin (not
      cropped or filtered). A screenshot of the shared picture or of the story in the Spotify app both work. It works
      with Wrapped in English, German, Spanish, French and other languages written in the Latin alphabet; names in other
      alphabets (like Cyrillic) can't be read, so add those artists with the search. Still not working? Just fill in the
      form yourself.</p>`)}

    <h2>Spotify and the playlist</h2>
    ${q('When do I have to verify my Spotify account?', `<p>Before you say "I'd like to connect" to a match. You can fill in
      your profile, see your matches and save your profile without it. Verified people get a ✓ and are shown first. If you don't
      verify within 14 days, other people stop seeing you.</p>`)}
    ${q('Why do I have to create a playlist?', `<p>If you and a match both say yes, you can share your Spotify username. So we
      must be sure the Spotify account is really yours, and that nobody can pretend to be you. Only the owner of a Spotify
      account can create playlists in it. So when a playlist with the name we gave you shows up in your account, we know
      it's yours. We never need your Spotify password.</p>`)}
    ${q('Can I delete the playlist afterwards?', `<p>Yes. We only need it once, when you paste the link.</p>`)}
    ${q('The playlist check doesn\'t work.', `<ul>
      <li>The playlist must be <strong>public</strong>: in Spotify, open it, tap ⋯ and choose "Make public" (or "Add to profile").</li>
      <li>Its name must contain the code we showed you. You can also rename a playlist you already have.</li>
      <li>Copy the link with ⋯ → Share → Copy link.</li></ul>`)}
    ${q('Can I connect a different Spotify account?', `<p>Each SameTune account has one Spotify account, and each Spotify account
      can only be used once. To switch, delete your SameTune account and sign up again with the other Spotify account.</p>`)}
    ${q('Is SameTune part of Spotify?', `<p>No. SameTune is an independent hobby project that uses Spotify's public developer
      tools. Spotify doesn't endorse or sponsor it.</p>`)}

    <h2>Matches</h2>
    ${q('Why don\'t I have any matches yet?', `<p>A match needs at least one artist you both listen to, and enough in common
      overall. With few people on SameTune, that takes time. We look again every time someone joins, and email you when
      we find someone (if you turned that on). More artists and a few top genres improve your chances.</p>`)}
    ${q('How is the match score calculated?', `<p>"Someone like me" is about music: shared artists, artists and genres in the
      same style, and your favourite artist count most. Where you live and your age count a little. For the soulmate
      you describe, everything you filled in counts. Every match shows the reasons. The exact formula is open
      source: ${source()}.</p>`)}
    ${q('Who can see my profile?', `<p>Only people you match with, and only your city, country, age, what you have in common
      and the score. That includes visitors who are trying SameTune before they save a profile. Never your email address. Your Spotify username is only shown if <em>you</em> choose to share it, after you
      both said "I'd like to connect". More in the <a href="/privacy">privacy policy</a>.</p>`)}
    ${q('How do I block or report someone?', `<p>Open <strong>Block or report</strong> on their match. Blocking is permanent,
      and they aren't told. You won't see each other again. A report also goes to the people running SameTune.</p>`)}
    ${q('How do I stop the emails?', `<p>Untick "Email me when I get a possible match" on <a href="/profile">My profile</a>.
      You'll still see new matches on the site.</p>`)}
    ${q('How can I give feedback?', `<p>Once you're logged in, use <strong>Feedback</strong> at the bottom of every page. Ideas,
      bugs, anything: we read everything. Or email ${contact()}.</p>`)}
    ${q('What does SameTune cost?', `<p>Nothing. It's free and non-profit, with no ads and no tracking.</p>`)}
  </article>`;
}
