import {
  ArrowRight,
  BellRing,
  Brain,
  Check,
  CloudSun,
  Database,
  FileCheck2,
  HeartPulse,
  Leaf,
  Mail,
  MapPin,
  Server,
  Smartphone,
  Sprout,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { CSSProperties } from "react";

import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { HeroVideo } from "@/features/landing/components/hero-video";
import styles from "@/features/landing/landing.module.css";

/** The product name reads the same in every language. */
const BRAND_NAME = "Green Guard";
const SHIELD = "/images/brand/shield.png";

const MODULES = [
  { key: "leaf", icon: Leaf, tech: "EfficientNet-B0" },
  { key: "soil", icon: Sprout, tech: "XGBoost" },
  { key: "weather", icon: CloudSun, tech: "Open-Meteo + LSTM" },
] as const;

// Research numbers: ai/API_CONTRACT.md (Module 1), ai/Stress_Module/docs/MODEL_DOCUMENTATION.md
// (Module 2) and ai/Weather_Module/Weather_Module/models/eval_report.json (Module 3).
const LEAF_TOP3 = [
  { crop: "maize", model: 96, chance: 75 },
  { crop: "cotton", model: 93, chance: 75 },
  { crop: "sugarcane", model: 92, chance: 60 },
  { crop: "tomato", model: 80, chance: 33 },
  { crop: "wheat", model: 63, chance: 43 },
  { crop: "rice", model: 62, chance: 50 },
] as const;
const SOIL_ACCURACY = [
  { key: "k", value: 65.8 },
  { key: "zn", value: 64.6 },
  { key: "p", value: 63.4 },
  { key: "n", value: 62.5 },
  { key: "b", value: 56.1 },
  { key: "mg", value: 54.0 },
] as const;
/** Mean absolute error on held-out days; lower is better. */
const WEATHER_MAE = [
  { key: "humidity", lstm: 5.25, persistence: 5.34, climatology: 14.75 },
  { key: "rain", lstm: 2.31, persistence: 2.64, climatology: 2.53 },
  { key: "temperature", lstm: 1.4, persistence: 1.24, climatology: 8.01 },
] as const;

const METHOD_STEPS = [
  { key: "farm", icon: MapPin },
  { key: "test", icon: Smartphone },
  { key: "api", icon: Server },
  { key: "store", icon: Database },
  { key: "show", icon: FileCheck2 },
] as const;
const STACK = [
  "Next.js 15",
  "TypeScript",
  "Django REST",
  "PostgreSQL",
  "PyTorch",
  "XGBoost",
  "LSTM",
  "Open-Meteo",
  "Groq",
  "Web Push",
] as const;

const TEAM = [
  { name: "Minahil Kamran", email: "minahilkamran1060@gmail.com" },
  { name: "Hamia Khalil", email: "hamiakhalil287@gmail.com" },
  { name: "Laiba Farooq", email: "laibafarooq0056@gmail.com" },
] as const;

/** Landing page: one short scroll from the video hero to the team. */
export default async function Home() {
  const t = await getTranslations("home");
  const pct = (v: number) => `${v}%`;

  return (
    <div className={styles.root}>
      <header className={styles.navWrap}>
        <nav className={`${styles.wrap} ${styles.nav}`} aria-label={t("nav.label")}>
          <Link href="/" className={styles.brand} aria-label={t("nav.home")} dir="ltr">
            <Image src={SHIELD} alt="" width={441} height={519} priority />
            <span>{BRAND_NAME}</span>
          </Link>
          <div className={styles.links}>
            <a href="#modules">{t("nav.modules")}</a>
            <a href="#preview">{t("nav.preview")}</a>
            <a href="#research">{t("nav.research")}</a>
            <a href="#team">{t("nav.team")}</a>
          </div>
          <div className={styles.tools}>
            <LanguageSwitcher />
            <Link href="/login" className={styles.login}>
              {t("logIn")}
            </Link>
            <Link href="/register" className={`${styles.btn} ${styles.btnSmall}`}>
              {t("signUp")}
            </Link>
          </div>
        </nav>
      </header>

      <main>
        {/* 1. Hero */}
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
              <a href="#modules" className={`${styles.btn} ${styles.btnGlass}`}>
                {t("hero.how")}
              </a>
            </div>
          </div>
        </section>

        {/* 2. Three AI modules */}
        <section className={`${styles.wrap} ${styles.section}`} id="modules" aria-labelledby="modules-title">
          <header className={styles.head}>
            <p className={styles.eyebrow}>{t("modules.eyebrow")}</p>
            <h2 id="modules-title" className={styles.h2}>
              {t("modules.title")}
            </h2>
            <p className={styles.text}>{t("modules.text")}</p>
          </header>
          <ol className={styles.modules}>
            {MODULES.map(({ key, icon: Icon, tech }, i) => (
              <li key={key} className={styles.card} data-module={key}>
                <span className={styles.moduleIcon}>
                  <Icon aria-hidden="true" />
                </span>
                <p className={styles.moduleNo}>{t("modules.module", { number: i + 1 })}</p>
                <h3>{t(`modules.${key}.name`)}</h3>
                <p>{t(`modules.${key}.text`)}</p>
                <p className={styles.moduleFoot}>
                  <span>{t(`modules.${key}.fact`)}</span>
                  <span dir="ltr">{tech}</span>
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* 3. The real app, in English and Urdu */}
        <section className={`${styles.wrap} ${styles.section} ${styles.split}`} id="preview" aria-labelledby="preview-title">
          <div className={styles.head}>
            <p className={styles.eyebrow}>{t("preview.eyebrow")}</p>
            <h2 id="preview-title" className={styles.h2}>
              {t("preview.title")}
            </h2>
            <p className={styles.text}>{t("preview.text")}</p>
            <ul className={styles.checks}>
              {(["rtl", "switch", "plain"] as const).map((key) => (
                <li key={key}>
                  <Check aria-hidden="true" />
                  {t(`preview.points.${key}`)}
                </li>
              ))}
            </ul>
          </div>
          <div className={styles.phones}>
            <figure>
              <Image
                src="/images/landing/phone-home-en.jpg"
                alt={t("preview.altEn")}
                width={780}
                height={1688}
                sizes="(max-width: 760px) 45vw, 260px"
              />
              <figcaption>{t("preview.en")}</figcaption>
            </figure>
            <figure>
              <Image
                src="/images/landing/phone-home-ur.jpg"
                alt={t("preview.altUr")}
                width={780}
                height={1688}
                sizes="(max-width: 760px) 45vw, 260px"
              />
              <figcaption>{t("preview.ur")}</figcaption>
            </figure>
          </div>
        </section>

        {/* 4. Health buddy */}
        <section className={`${styles.wrap} ${styles.section}`} id="buddy" aria-labelledby="buddy-title">
          <div className={styles.buddy}>
            <span className={styles.heart} aria-hidden="true">
              <HeartPulse />
            </span>
            <div>
              <p className={styles.eyebrow}>{t("buddy.eyebrow")}</p>
              <h2 id="buddy-title" className={styles.h2}>
                {t("buddy.title")}
              </h2>
              <p className={styles.text}>{t("buddy.text")}</p>
              <ol className={styles.buddySteps}>
                {(
                  [
                    ["read", Database],
                    ["think", Brain],
                    ["alert", BellRing],
                  ] as const
                ).map(([key, Icon]) => (
                  <li key={key}>
                    <Icon aria-hidden="true" />
                    {t(`buddy.steps.${key}`)}
                  </li>
                ))}
              </ol>
              <p className={styles.small}>{t("buddy.rule")}</p>
            </div>
          </div>
        </section>

        {/* 5. Research results and charts */}
        <section className={`${styles.wrap} ${styles.section}`} id="research" aria-labelledby="research-title">
          <header className={styles.head}>
            <p className={styles.eyebrow}>{t("research.eyebrow")}</p>
            <h2 id="research-title" className={styles.h2}>
              {t("research.title")}
            </h2>
            <p className={styles.text}>{t("research.text")}</p>
          </header>

          <div className={styles.charts}>
            <article className={styles.card}>
              <h3>{t("research.leaf.title")}</h3>
              <p className={styles.stat}>
                <b>{t("research.leaf.stat")}</b> {t("research.leaf.statText")}
              </p>
              <p className={styles.legend} data-kind="marker">
                <span data-series="model">{t("research.leaf.model")}</span>
                <span data-series="base">{t("research.leaf.chance")}</span>
              </p>
              <ul className={styles.bars}>
                {LEAF_TOP3.map((row) => (
                  <li key={row.crop}>
                    <span className={styles.barLabel}>{t(`research.crops.${row.crop}`)}</span>
                    <span className={styles.track}>
                      <i data-series="model" style={{ width: pct(row.model) }} />
                      <i data-series="base" style={{ width: pct(row.chance) }} />
                    </span>
                    <span className={styles.barValue} dir="ltr">
                      {row.model}% <small>/ {row.chance}%</small>
                    </span>
                  </li>
                ))}
              </ul>
              <p className={styles.small}>{t("research.leaf.note")}</p>
            </article>

            <article className={styles.card}>
              <h3>{t("research.soil.title")}</h3>
              <p className={styles.stat}>
                <b dir="ltr">{t("research.soil.stat")}</b> {t("research.soil.statText")}
              </p>
              <ul className={`${styles.bars} ${styles.withChance}`} style={{ "--chance": "33.3%" } as CSSProperties}>
                {SOIL_ACCURACY.map((row) => (
                  <li key={row.key}>
                    <span className={styles.barLabel}>{t(`research.nutrients.${row.key}`)}</span>
                    <span className={styles.track}>
                      <i data-series="model" style={{ width: pct(row.value) }} />
                    </span>
                    <span className={styles.barValue} dir="ltr">
                      {row.value.toFixed(1)}%
                    </span>
                  </li>
                ))}
              </ul>
              <p className={styles.chanceKey}>{t("research.soil.chance")} 33%</p>
              <p className={styles.small}>{t("research.soil.note")}</p>
            </article>

            <article className={styles.card}>
              <h3>{t("research.weather.title")}</h3>
              <p className={styles.stat}>
                <b dir="ltr">{t("research.weather.stat")}</b> {t("research.weather.statText")}
              </p>
              <p className={styles.legend}>
                <span data-series="model">{t("research.weather.lstm")}</span>
                <span data-series="base">{t("research.weather.persistence")}</span>
                <span data-series="far">{t("research.weather.climatology")}</span>
              </p>
              <div className={styles.groups}>
                {WEATHER_MAE.map((row) => {
                  const max = Math.max(row.lstm, row.persistence, row.climatology);
                  return (
                    <div key={row.key} className={styles.group}>
                      <p>{t(`research.weather.${row.key}`)}</p>
                      {(["lstm", "persistence", "climatology"] as const).map((series) => (
                        <span key={series} className={styles.track} data-row>
                          <i
                            data-series={series === "lstm" ? "model" : series === "persistence" ? "base" : "far"}
                            style={{ width: pct((row[series] / max) * 100) }}
                          />
                          <b dir="ltr">{row[series].toFixed(2)}</b>
                        </span>
                      ))}
                    </div>
                  );
                })}
              </div>
              <p className={styles.small}>
                {t("research.weather.lower")}. {t("research.weather.note")}
              </p>
            </article>
          </div>
        </section>

        {/* 6. Technology and methodology */}
        <section className={`${styles.wrap} ${styles.section}`} id="method" aria-labelledby="method-title">
          <header className={styles.head}>
            <p className={styles.eyebrow}>{t("method.eyebrow")}</p>
            <h2 id="method-title" className={styles.h2}>
              {t("method.title")}
            </h2>
          </header>
          <ol className={styles.flow}>
            {METHOD_STEPS.map(({ key, icon: Icon }, i) => (
              <li key={key}>
                <span className={styles.flowIcon}>
                  <Icon aria-hidden="true" />
                </span>
                <b>{i + 1}</b>
                <span>{t(`method.steps.${key}`)}</span>
              </li>
            ))}
          </ol>
          <div className={styles.methodFoot}>
            <ul className={styles.checks}>
              {(["heldOut", "baseline", "honest"] as const).map((key) => (
                <li key={key}>
                  <Check aria-hidden="true" />
                  {t(`method.rules.${key}`)}
                </li>
              ))}
            </ul>
            <div>
              <p className={styles.small}>{t("method.stack")}</p>
              <ul className={styles.stack} dir="ltr">
                {STACK.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 7. Validation */}
        <section className={`${styles.wrap} ${styles.section}`} id="validation" aria-labelledby="validation-title">
          <header className={styles.head}>
            <p className={styles.eyebrow}>{t("validation.eyebrow")}</p>
            <h2 id="validation-title" className={styles.h2}>
              {t("validation.title")}
            </h2>
          </header>
          <ul className={styles.proof}>
            {(["photos", "days", "live"] as const).map((key) => (
              <li key={key} className={styles.card}>
                <b>{t(`validation.${key}.value`)}</b>
                <strong>{t(`validation.${key}.label`)}</strong>
                <span>{t(`validation.${key}.text`)}</span>
              </li>
            ))}
          </ul>
          <figure className={styles.quote}>
            <figcaption>{t("validation.quoteLabel")}</figcaption>
            <blockquote dir="ltr" lang="en">
              <strong>{t("validation.quoteTitle")}</strong> {t("validation.quote")}
            </blockquote>
          </figure>
        </section>

        {/* 8. Team and sign-up */}
        <section className={`${styles.wrap} ${styles.section}`} id="team" aria-labelledby="team-title">
          <header className={styles.head}>
            <p className={styles.eyebrow}>{t("team.eyebrow")}</p>
            <h2 id="team-title" className={styles.h2}>
              {t("team.title")}
            </h2>
            <p className={styles.text}>{t("team.text")}</p>
          </header>
          <ul className={styles.team}>
            {TEAM.map((member) => (
              <li key={member.email} className={styles.card} dir="ltr">
                <span className={styles.avatar} aria-hidden="true">
                  {member.name.charAt(0)}
                </span>
                <strong>{member.name}</strong>
                <a href={`mailto:${member.email}`}>
                  <Mail aria-hidden="true" />
                  {member.email}
                </a>
              </li>
            ))}
          </ul>

          <div className={styles.cta}>
            <h2 className={styles.h2}>{t("cta.title")}</h2>
            <p className={styles.text}>{t("cta.text")}</p>
            <Link href="/register" className={styles.btn}>
              {t("cta.button")}
              <ArrowRight className={styles.flip} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`${styles.wrap} ${styles.footRow}`}>
          <Link href="/" className={styles.brand} dir="ltr">
            <Image src={SHIELD} alt="" width={441} height={519} />
            <span>{BRAND_NAME}</span>
          </Link>
          <p>{t("footer.about")}</p>
          <nav aria-label={t("footer.legal")} className={styles.footLinks}>
            <Link href="/privacy">{t("footer.privacy")}</Link>
            <Link href="/terms">{t("footer.terms")}</Link>
          </nav>
        </div>
        <div className={`${styles.wrap} ${styles.footBase}`}>
          <span>{t("footer.rights", { year: new Date().getFullYear() })}</span>
          <span>{t("footer.credits")}</span>
        </div>
      </footer>
    </div>
  );
}
