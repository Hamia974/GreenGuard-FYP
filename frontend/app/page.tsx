import { ArrowRight, BellRing, ChevronDown, Phone, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { getTranslations } from "next-intl/server";

import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { WakeServices } from "@/components/wake-services";
import { HeroVideo } from "@/features/landing/components/hero-video";
import { SandIntro } from "@/features/landing/components/sand-intro";
import { SandTitle } from "@/features/landing/components/sand-title";
import { SmoothScroll } from "@/features/landing/components/smooth-scroll";
import { Steps } from "@/features/landing/components/steps";
import styles from "@/features/landing/landing.module.css";

/** The product name reads the same in every language. */
const BRAND_NAME = "Green Guard";
const SHIELD = "/images/brand/shield.png";
const POSTER = "/videos/farm-drone-poster.jpg";

const NAV = ["what", "how", "results", "faq"] as const;

/** Sand grains that trickle from the Scroll cue: start delay (s), sideways drift (px). */
const CUE_GRAINS = [
  [0, -3], [0.3, 4], [0.6, -1], [0.9, 5], [1.2, -5], [1.5, 2], [1.8, -2], [2.1, 3],
] as const;

/** The four questions a farmer brings, each with a photo and its place's colour from the app. */
const QUESTIONS: {
  key: "leaf" | "soil" | "weather" | "buddy";
  photo: string;
  href: string;
}[] = [
  {
    key: "leaf",
    photo: "/images/landing/services/leaf-farm.jpg",
    href: "#how",
  },
  { key: "soil", photo: "/images/landing/services/soil-warm.jpg", href: "#how" },
  { key: "weather", photo: "/images/irrigation/rain_fed.jpg", href: "#how" },
  { key: "buddy", photo: "/images/landing/services/buddy-morning.jpg", href: "#faq" },
];

const STATS = [
  { value: "07", key: "crops" },
  { value: "38", key: "classes" },
  { value: "03", key: "checks" },
  { value: "02", key: "languages" },
] as const;

const SDGS = ["2", "12", "13", "15"] as const;

/** Top-3 accuracy of the leaf model on its test set, per crop. */
const RESULTS = [
  { crop: "potato", value: 96 },
  { crop: "maize", value: 96 },
  { crop: "cotton", value: 93 },
  { crop: "sugarcane", value: 92 },
  { crop: "tomato", value: 85 },
] as const;

const NUTRIENTS = ["N", "P", "K", "Mg", "Zn", "B"] as const;

/** What it is built with, by part; plain names, no logos. */
const STACK = [
  {
    key: "frontend",
    items: ["Next.js", "React", "TypeScript", "Tailwind CSS", "Three.js"],
  },
  {
    key: "backend",
    items: ["Django REST Framework", "FastAPI", "PostgreSQL (Supabase)"],
  },
  {
    key: "ai",
    items: [
      "EfficientNet-B0",
      "Isolation Forest",
      "XGBoost",
      "LSTM",
      "GPT-OSS 120B on Groq",
    ],
  },
  { key: "hosting", items: ["Docker", "Render", "Vercel"] },
] as const;

/** Farm visit photos from the team's own field trips (portrait, 4:5). */
const VISIT_PHOTOS = [1, 2, 3].map(
  (n) => `/images/landing/research/visit-${n}.jpg`,
);

const FAQ = ["need", "spray", "sure", "buddy"] as const;

/**
 * The team. Fill in each LinkedIn profile URL and phone number (with the
 * country code if you like, e.g. "+92 300 1234567"); a link shows once it is
 * filled in. The number itself is not shown, only a call button.
 */
const TEAM: { name: string; email: string; linkedin: string; phone: string }[] =
  [
    {
      name: "Minahil Kamran",
      email: "minahilkamran1060@gmail.com",
      linkedin: "https://www.linkedin.com/in/minahilkamran1/",
      phone: "0312-4259315",
    },
    {
      name: "Hamia Khalil",
      email: "hamiakhalil287@gmail.com",
      linkedin: "https://www.linkedin.com/in/hamia-khalil-766899335/",
      phone: "0302-0448628",
    },
    {
      name: "Laiba Farooq",
      email: "laibafarooq0056@gmail.com",
      linkedin: "https://www.linkedin.com/in/laiba-farooq-858b95310/",
      phone: "0301-5822786",
    },
  ];

/** LinkedIn's "in" mark; lucide has no brand icons. */
function LinkedInIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.75h4v11H3v-11Zm6.5 0h3.83v1.5h.05c.53-1 1.84-1.8 3.62-1.8 3.87 0 4.5 2.4 4.5 5.53v5.77h-4v-5.1c0-1.22-.02-2.8-1.7-2.8-1.71 0-1.97 1.33-1.97 2.7v5.2h-4v-11Z"
      />
    </svg>
  );
}

function SdgIcons({
  t,
  size,
}: {
  t: Awaited<ReturnType<typeof getTranslations<"home">>>;
  size: number;
}) {
  return (
    <div className={styles.sdgs}>
      {SDGS.map((goal) => (
        <Image
          key={goal}
          src={`/images/landing/sdg/sdg-${goal.padStart(2, "0")}.jpg`}
          alt={t(`research.sdg.${goal}`)}
          width={size}
          height={size}
        />
      ))}
    </div>
  );
}

/**
 * Landing page, one screen per section: the video hero, what it does, the
 * vision, how it works, screens, research and
 * results, questions, the last call and the team.
 */
export default async function Home() {
  const t = await getTranslations("home");
  const tc = await getTranslations("crops");
  // The vision, word by word so it can light up as it scrolls in; the middle sentence stands out.
  const visionWords = (["lead", "strong", "rest"] as const).flatMap((part) =>
    t(`vision.${part}`)
      .split(" ")
      .map((word) => ({ word, strong: part === "strong" })),
  );

  return (
    <div className={styles.root}>
      <SmoothScroll />
      <SandIntro />
      <WakeServices />
      <header className={styles.navWrap}>
        <nav className={styles.nav} aria-label={t("nav.label")}>
          <Link
            href="/"
            className={styles.brand}
            aria-label={t("nav.home")}
            dir="ltr"
          >
            <Image src={SHIELD} alt="" width={441} height={519} priority />
            <span>{BRAND_NAME}</span>
          </Link>
          <div className={styles.navLinks}>
            {NAV.map((key) => (
              <a key={key} href={`#${key}`}>
                {t(`nav.${key}`)}
              </a>
            ))}
          </div>
          <div className={styles.tools}>
            <ThemeToggle className={styles.themeToggle} />
            <LanguageSwitcher />
            <Link href="/login" className={styles.login}>
              {t("logIn")}
            </Link>
            <Link
              href="/register"
              className={`${styles.btn} ${styles.btnSmall}`}
            >
              {t("signUp")}
            </Link>
          </div>
        </nav>
      </header>

      <main>
        <section className={styles.hero}>
          <HeroVideo />
          <div className={`${styles.wrap} ${styles.heroCopy}`}>
            <p className={styles.heroBrand} dir="ltr">
              <Image src={SHIELD} alt="" width={441} height={519} priority />
              {BRAND_NAME}
            </p>
            <h1 className={styles.title}>{t("hero.title")}</h1>
            <p className={styles.lead}>{t("hero.description")}</p>
            <div className={styles.actions}>
              <Link href="/register" className={styles.btn}>
                {t("hero.start")}
                <ArrowRight className={styles.flip} aria-hidden="true" />
              </Link>
              <a href="#how" className={`${styles.btn} ${styles.btnGlass}`}>
                {t("hero.how")}
              </a>
            </div>
          </div>
          <a href="#what" className={styles.scrollCue}>
            {t("hero.scroll")}
            <ChevronDown aria-hidden="true" />
            {CUE_GRAINS.map(([delay, drift], i) => (
              <i
                key={i}
                aria-hidden="true"
                style={{ "--delay": `${delay}s`, "--drift": `${drift}px` } as CSSProperties}
              />
            ))}
          </a>
        </section>

        {/* What can it do for you? */}
        <section
          className={`${styles.wrap} ${styles.section}`}
          id="what"
          aria-labelledby="what-title"
        >
          <SandTitle
            id="what-title"
            className={`${styles.h2} ${styles.center}`}
            text={t("what.title")}
          />
          <ul className={styles.questions}>
            {QUESTIONS.map(({ key, photo, href }, i) => (
              <li key={key} className={styles.qCard} data-i={i + 1}>
                <a href={href} className={styles.question} data-tone={key}>
                  <span className={styles.qPhoto}>
                    <span className={styles.qFrame}>
                      <Image
                        src={photo}
                        alt=""
                        width={480}
                        height={600}
                        sizes="(max-width: 900px) 45vw, 230px"
                      />
                    </span>
                    <span className={styles.qNo} dir="ltr">
                      0{i + 1}
                    </span>
                    {key === "buddy" ? (
                      <span className={styles.qAlert} aria-hidden="true">
                        <BellRing />
                        <span>
                          <small dir="ltr">Green Guard · 7:00 AM</small>
                          {t("what.buddy.alert")}
                        </span>
                      </span>
                    ) : null}
                    <span className={styles.qWord} aria-hidden="true">
                      {t(`what.${key}.word`)}
                    </span>
                  </span>
                  <b>{t(`what.${key}.q`)}</b>
                  <span className={styles.qText}>{t(`what.${key}.a`)}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        {/* Our vision */}
        <section
          className={`${styles.wrap} ${styles.section} ${styles.vision}`}
          aria-label={t("vision.label")}
        >
          <p className={styles.eyebrow}>{t("vision.label")}</p>
          <p className={styles.about}>
            {visionWords.map(({ word, strong }, n) => (
              <span
                key={n}
                className={strong ? styles.aboutStrong : undefined}
                style={
                  {
                    "--a": `${10 + (n / visionWords.length) * 36}%`,
                    "--b": `${16 + (n / visionWords.length) * 36}%`,
                  } as CSSProperties
                }
              >
                {word}{" "}
              </span>
            ))}
          </p>
        </section>

        {/* How it works */}
        <section
          className={`${styles.wrap} ${styles.section}`}
          id="how"
          aria-labelledby="how-title"
        >
          <Steps />
        </section>

        {/* Computer or phone, English or Urdu */}
        <section
          className={`${styles.wrap} ${styles.section}`}
          aria-labelledby="screens-title"
        >
          <SandTitle
            id="screens-title"
            className={`${styles.h2} ${styles.center}`}
            text={t("screens.title")}
          />
          <div className={styles.screens}>
            <dl className={`${styles.stats} ${styles.rise}`}>
              {STATS.map(({ value, key }) => (
                <div key={key}>
                  <dt dir="ltr">{value}</dt>
                  <dd>{t(`screens.stats.${key}`)}</dd>
                </div>
              ))}
            </dl>
            <div className={styles.devices}>
              <figure className={styles.monitor}>
                <div className={styles.monitorScreen}>
                  <Image
                    src="/images/landing/demo/farm-input-en.jpg"
                    alt={t("screens.desktopAlt")}
                    width={1440}
                    height={900}
                    sizes="(max-width: 900px) 90vw, 640px"
                  />
                </div>
                <div className={styles.monitorNeck} aria-hidden="true" />
                <div className={styles.monitorFoot} aria-hidden="true" />
                <figcaption className={styles.chip}>
                  <i aria-hidden="true" />
                  {t("screens.desktop")}
                </figcaption>
              </figure>
              <figure className={styles.phone}>
                <span lang="ur" className={styles.urBadge}>
                  اردو
                </span>
                <div className={styles.phoneScreen}>
                  <Image
                    src="/images/landing/phone-home-ur.jpg"
                    alt={t("screens.phoneAlt")}
                    width={780}
                    height={1688}
                    sizes="(max-width: 900px) 30vw, 220px"
                  />
                </div>
              </figure>
            </div>
          </div>
        </section>

        {/* Research on the ground, and the results */}
        <div className={`${styles.wrap} ${styles.section}`}>
          <section
            className={`${styles.card} ${styles.research}`}
            aria-labelledby="research-title"
          >
            <div className={styles.frames}>
              {VISIT_PHOTOS.map((src, i) => (
                <figure key={i} className={styles.frame}>
                  <Image
                    src={src}
                    alt={t("research.photo")}
                    width={400}
                    height={500}
                    sizes="220px"
                  />
                </figure>
              ))}
            </div>
            <div className={styles.rise}>
              <h2 id="research-title" className={styles.h3}>
                {t.rich("research.title", {
                  em: (chunks) => <em>{chunks}</em>,
                })}
              </h2>
              <p className={styles.text}>{t("research.text")}</p>
              <SdgIcons t={t} size={56} />
            </div>
          </section>

          {/* Results */}
          <section
            className={`${styles.card} ${styles.rise}`}
            id="results"
            aria-labelledby="results-title"
          >
            <div className={styles.resultsHead}>
              <div>
                <h2 id="results-title" className={styles.h3}>
                  {t("results.title")}
                </h2>
                <p className={styles.text}>{t("results.text")}</p>
              </div>
              <div className={styles.nutrients}>
                <b dir="ltr">6</b>
                <span>{t("results.nutrients")}</span>
                <ul dir="ltr">
                  {NUTRIENTS.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </div>
            </div>
            <ul className={styles.results}>
              {RESULTS.map(({ crop, value }) => (
                <li key={crop}>
                  <b dir="ltr">
                    <span className={styles.srOnly}>{value}%</span>
                    <span
                      className={styles.count}
                      style={{ "--v": value } as CSSProperties}
                      aria-hidden="true"
                    />
                  </b>
                  <span>{tc(crop)}</span>
                  <i className={styles.track} aria-hidden="true">
                    <i style={{ width: `${value}%` }} />
                  </i>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Questions, and what it is built with */}
        <section
          className={`${styles.wrap} ${styles.section}`}
          id="faq"
          aria-labelledby="faq-title"
        >
          <div className={styles.faqSplit}>
            <div>
              <SandTitle id="faq-title" className={styles.h2} text={t("faq.title")} />
              <div className={styles.faq}>
                {FAQ.map((key) => (
                  <details key={key} className={styles.rise}>
                    <summary>
                      {t(`faq.items.${key}.q`)}
                      <Plus aria-hidden="true" />
                    </summary>
                    <p>{t(`faq.items.${key}.a`)}</p>
                  </details>
                ))}
              </div>
            </div>
            <section
              className={`${styles.card} ${styles.stack} ${styles.rise}`}
              aria-labelledby="stack-title"
            >
              <h3 id="stack-title" className={styles.eyebrow}>
                {t("footer.built")}
              </h3>
              <dl>
                {STACK.map(({ key, items }) => (
                  <div key={key}>
                    <dt>{t(`footer.stack.${key}`)}</dt>
                    <dd dir="ltr">{items.join(" · ")}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </section>

        <section
          className={styles.ctaBand}
          style={{ backgroundImage: `url(${POSTER})` }}
          aria-labelledby="cta-title"
        >
          <SandTitle
            id="cta-title"
            className={`${styles.h2} ${styles.ctaTitle}`}
            text={t("cta.title")}
          />
          <div className={`${styles.actions} ${styles.rise}`}>
            <Link href="/register" className={styles.btn}>
              {t("signUp")}
              <ArrowRight className={styles.flip} aria-hidden="true" />
            </Link>
            <Link href="/login" className={`${styles.btn} ${styles.btnGlass}`}>
              {t("logIn")}
            </Link>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`${styles.wrap} ${styles.footGrid}`}>
          <div>
            <Link href="/" className={styles.brand} dir="ltr">
              <Image src={SHIELD} alt="" width={441} height={519} />
              <span>{BRAND_NAME}</span>
            </Link>
          </div>
          <h2 className={styles.srOnly}>{t("footer.team")}</h2>
          {TEAM.map((member) => (
            <div key={member.email} className={styles.member} dir="ltr">
              <b>{member.name}</b>
              <a href={`mailto:${member.email}`}>{member.email}</a>
              {member.linkedin || member.phone ? (
                <p className={styles.memberLinks}>
                  {member.linkedin ? (
                    <a
                      href={member.linkedin.trim()}
                      className={styles.iconLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={t("footer.linkedin", { name: member.name })}
                    >
                      <LinkedInIcon />
                    </a>
                  ) : null}
                  {member.phone ? (
                    <a
                      href={`tel:${member.phone.replace(/[^+\d]/g, "")}`}
                      className={styles.iconLink}
                      aria-label={t("footer.call", { name: member.name })}
                    >
                      <Phone aria-hidden="true" />
                    </a>
                  ) : null}
                </p>
              ) : null}
            </div>
          ))}
        </div>
        <div className={`${styles.wrap} ${styles.footBase}`}>
          <span>{t("footer.rights", { year: new Date().getFullYear() })}</span>
          <Link href="/privacy">{t("footer.privacy")}</Link>
          <Link href="/terms">{t("footer.terms")}</Link>
        </div>
      </footer>
    </div>
  );
}
