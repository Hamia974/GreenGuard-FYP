import {
  ArrowDown,
  ArrowRight,
  BadgeCheck,
  Bell,
  Brain,
  Check,
  ChevronDown,
  CloudSun,
  Columns3,
  Globe,
  Leaf,
  Mail,
  Smartphone,
  Sprout,
  TriangleAlert,
  Upload,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { FieldStory, type VideoSource } from "@/features/landing/components/field-story";
import { LandingMap } from "@/features/landing/components/landing-map";
import { LanguageCompare } from "@/features/landing/components/language-compare";
import styles from "@/features/landing/landing.module.css";
import { SUPPORTED_CROPS } from "@/features/module1/types";
import urCrops from "@/messages/ur/crops.json";

/** The product name reads the same in every language. */
const BRAND_NAME = "Green Guard";
const SHIELD = "/images/brand/shield.png";
const POSTER = "/videos/hero-poster.jpg";

/** Owner's drone footage plus a sunlit leaf close-up, compressed for the web. */
const VIDEO_SOURCES: VideoSource[] = [
  { src: "/videos/hero-720.webm", type: "video/webm", media: "(max-width: 900px)" },
  { src: "/videos/hero-720.mp4", type: "video/mp4", media: "(max-width: 900px)" },
  { src: "/videos/hero-1080.webm", type: "video/webm" },
  { src: "/videos/hero-1080.mp4", type: "video/mp4" },
];

const STEPS = ["upload", "analysis", "environment", "insights"] as const;

const CAPABILITIES = [
  { key: "disease", image: "/images/symptoms/leaf_curling_brittle.jpg", icon: Leaf },
  { key: "nutrient", image: "/images/symptoms/interveinal_chlorosis_older_leaves.jpg", icon: Sprout },
  { key: "weather", image: "/images/landing/cap-weather.jpg", icon: CloudSun },
] as const;

/** Example readings for the environment step; labelled as examples on the page. */
const READINGS = [
  { key: "temperature", value: "28", unit: "°C", share: 0.56 },
  { key: "humidity", value: "71", unit: "%", share: 0.71 },
  { key: "rain", value: "2", unit: "mm", share: 0.12 },
  { key: "wind", value: "3", unit: "m/s", share: 0.22 },
] as const;

const RISKS = [
  { key: "fungus", level: "moderate" },
  { key: "heat", level: "low" },
  { key: "drought", level: "moderate" },
] as const;

const FAQ = ["what", "how", "crops", "hardware", "urdu", "accuracy", "who"] as const;

const TEAM = [
  { name: "Minahil Kamran", email: "minahilkamran1060@gmail.com" },
  { name: "Hamia Khalil", email: "hamiakhalil287@gmail.com" },
  { name: "Laiba Farooq", email: "laibafarooq0056@gmail.com" },
] as const;

/**
 * Landing page, "Field to screen" (AgriTech Intelligence). The cinematic
 * video plays behind the hero; on scroll it shrinks into an app window that
 * walks through the Green Guard journey, step by step.
 */
export default async function Home() {
  const t = await getTranslations("home");
  const tCrops = await getTranslations("crops");

  return (
    <div className={styles.root}>
      <div className={styles.navWrap}>
        <nav className={`${styles.wrap} ${styles.nav}`} aria-label={t("nav.label")}>
          <Link href="/" className={styles.brand} aria-label={t("nav.home")} dir="ltr">
            <Image src={SHIELD} alt="" width={441} height={519} priority />
            <span className={styles.brandName}>{BRAND_NAME}</span>
          </Link>
          <div className={styles.links}>
            <a href="#how">{t("nav.how")}</a>
            <a href="#capabilities">{t("nav.capabilities")}</a>
            <a href="#map">{t("nav.map")}</a>
            <a href="#faq">{t("nav.faq")}</a>
          </div>
          <div className={styles.tools}>
            <LanguageSwitcher />
            <Link href="/login" className={styles.navLogin}>
              {t("logIn")}
            </Link>
            <Link href="/register" className={`${styles.btn} ${styles.btnSmall} ${styles.btnPrimary}`}>
              {t("signUp")}
            </Link>
          </div>
        </nav>
      </div>

      <FieldStory sources={VIDEO_SOURCES} poster={POSTER}>
        {/* 1. Hero */}
        <section className={styles.hero} id="top" data-hero>
          <div className={styles.wrap}>
            <div className={styles.heroCopy}>
              <h1 className={styles.title}>{t("hero.title")}</h1>
              <p className={styles.description}>{t("hero.description")}</p>
              <div className={styles.actions}>
                <Link href="/register" className={`${styles.btn} ${styles.btnPrimary}`}>
                  {t("hero.start")}
                  <ArrowRight className={styles.flip} aria-hidden="true" />
                </Link>
                <a href="#how" className={`${styles.btn} ${styles.btnGlass}`}>
                  {t("hero.how")}
                </a>
              </div>
            </div>
          </div>
          <a href="#how" className={styles.scrollCue} aria-label={t("hero.scroll")}>
            <ArrowDown aria-hidden="true" />
          </a>
        </section>

        {/* 2. How Green Guard works: the video becomes the app */}
        <section className={styles.story} id="how" data-story aria-labelledby="how-title">
          <div className={styles.storyStick}>
            <div className={`${styles.wrap} ${styles.storyGrid}`}>
              <div className={styles.storyText} data-story-text>
                <p className={styles.eyebrow}>{t("story.eyebrow")}</p>
                <h2 id="how-title" className={styles.h2}>
                  {t("story.title")}
                </h2>
                <ol className={styles.steps}>
                  {STEPS.map((step, i) => (
                    <li key={step} className={styles.step} data-step data-active={i === 0 ? "" : undefined}>
                      <span className={styles.stepNumber}>0{i + 1}</span>
                      <span>
                        <span className={styles.stepKicker}>{t(`story.${step}.kicker`)}</span>
                        <strong>{t(`story.${step}.title`)}</strong>
                        <span className={styles.stepBody}>
                          {t(`story.${step}.text`)}
                          {step !== "insights" && <em>{t(`story.${step}.next`)}</em>}
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
              <div className={styles.storyFrame} data-story-frame>
                <div className={styles.frameBar} aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  {STEPS.map((step, i) => (
                    <span key={step} data-step-label data-active={i === 0 ? "" : undefined}>
                      {t("story.step", { current: i + 1, total: STEPS.length })}
                    </span>
                  ))}
                  <b className={styles.frameProgress} />
                </div>
                <div className={styles.frameScreen}>
                  {/* 01: a leaf photo goes into the real upload screen */}
                  <div className={`${styles.shot} ${styles.sceneUpload}`} data-shot>
                    <Image
                      className={styles.sceneBase}
                      src="/images/landing/step-leaf.jpg"
                      alt={t("story.upload.title")}
                      width={2560}
                      height={1600}
                      sizes="(max-width: 760px) 100vw, 820px"
                    />
                    <span className={styles.uploadCard}>
                      <Image src="/images/landing/upload-phone.jpg" alt="" fill sizes="280px" />
                    </span>
                    <span className={styles.uploadBar}>
                      <span className={styles.uploadLabel}>
                        <Upload aria-hidden="true" />
                        {t("story.uploading")}
                      </span>
                      <span className={styles.uploadDone}>
                        <Check aria-hidden="true" />
                        {t("story.ready")}
                      </span>
                      <i>
                        <b />
                      </i>
                    </span>
                  </div>

                  {/* 02: the scan, then the real result screen */}
                  <div className={`${styles.shot} ${styles.sceneScan}`} data-shot>
                    <span className={styles.scanStage}>
                      <Image src="/images/crops/wheat.jpg" alt="" fill sizes="(max-width: 760px) 100vw, 820px" />
                      <span className={styles.scanGrid} />
                      <span className={styles.scanLine} />
                      <span className={styles.scanLabel} dir="ltr">
                        {t("story.analysing")}
                      </span>
                    </span>
                    <Image
                      className={`${styles.sceneBase} ${styles.scanResult}`}
                      src="/images/landing/step-result.jpg"
                      alt={t("story.analysis.title")}
                      width={2560}
                      height={1600}
                      sizes="(max-width: 760px) 100vw, 820px"
                    />
                  </div>

                  {/* 03: the farm from above, with weather and soil readings */}
                  <div className={`${styles.shot} ${styles.sceneEnv}`} data-shot>
                    <Image
                      src="/images/landing/step-map.jpg"
                      alt={t("story.environment.title")}
                      fill
                      sizes="(max-width: 760px) 100vw, 820px"
                    />
                    <span className={styles.envMarker} aria-hidden="true" />
                    <span className={styles.envExample}>{t("story.example")}</span>
                    <span className={styles.envPanel}>
                      {READINGS.map((reading, i) => (
                        <span
                          key={reading.key}
                          className={styles.envGauge}
                          style={{ ["--i" as string]: i, ["--share" as string]: reading.share }}
                        >
                          <span>{t(`story.${reading.key}`)}</span>
                          <strong dir="ltr">
                            {reading.value}
                            <small>{reading.unit}</small>
                          </strong>
                          <i>
                            <b />
                          </i>
                        </span>
                      ))}
                      <span className={styles.envMoisture} style={{ ["--i" as string]: 4, ["--share" as string]: 0.34 }}>
                        <span>{t("story.moisture")}</span>
                        <strong dir="ltr">
                          34<small>%</small>
                        </strong>
                        <i>
                          <b />
                        </i>
                      </span>
                      <span className={styles.envRisks} style={{ ["--i" as string]: 5 }}>
                        {RISKS.map((risk) => (
                          <span key={risk.key} className={styles.envRisk} data-level={risk.level}>
                            {t(`story.${risk.key}`)} · {t(`story.${risk.level}`)}
                          </span>
                        ))}
                      </span>
                    </span>
                  </div>

                  {/* 04: the real home screen */}
                  <div className={`${styles.shot} ${styles.sceneInsights}`} data-shot>
                    <Image
                      className={styles.sceneBase}
                      src="/images/landing/step-farm.jpg"
                      alt={t("story.insights.title")}
                      width={2560}
                      height={1600}
                      sizes="(max-width: 760px) 100vw, 820px"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </FieldStory>

      <main>
        <section className={`${styles.wrap} ${styles.closing}`} aria-labelledby="closing-title">
          <h2 id="closing-title" className={styles.closingTitle}>
            {t("story.closingTitle")} <span>{t("story.closingText")}</span>
          </h2>
          <Link href="/register" className={`${styles.btn} ${styles.btnPrimary}`}>
            {t("story.closingCta")}
            <ArrowRight className={styles.flip} aria-hidden="true" />
          </Link>
        </section>

        {/* 3. Three plant health capabilities */}
        <section className={`${styles.wrap} ${styles.section}`} id="capabilities" aria-labelledby="cap-title">
          <div className={styles.head}>
            <p className={styles.eyebrow}>{t("capabilities.eyebrow")}</p>
            <h2 id="cap-title" className={styles.h2}>
              {t("capabilities.title")}
            </h2>
          </div>
          <ul className={styles.capabilities}>
            {CAPABILITIES.map((cap) => (
              <li key={cap.key}>
                <Link href="/register" className={styles.capability}>
                  <span className={styles.capPhoto}>
                    <Image src={cap.image} alt="" fill sizes="(max-width: 900px) 100vw, 380px" />
                  </span>
                  <span className={styles.capBody}>
                    <span className={styles.capIcon}>
                      <cap.icon aria-hidden="true" />
                    </span>
                    <strong>{t(`capabilities.${cap.key}.title`)}</strong>
                    <span>{t(`capabilities.${cap.key}.text`)}</span>
                    <span className={styles.capLink}>
                      {t("capabilities.start")}
                      <ArrowRight className={styles.flip} aria-hidden="true" />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* 4. AI intelligence and the farm map */}
        <section className={`${styles.wrap} ${styles.section}`} id="map" aria-labelledby="map-title">
          <div className={styles.mapLayout}>
            <div className={styles.mapIntro}>
              <div className={styles.head}>
                <p className={styles.eyebrow}>{t("map.eyebrow")}</p>
                <h2 id="map-title" className={styles.h2}>
                  {t("map.title")}
                </h2>
                <p className={styles.lead}>{t("map.lead")}</p>
              </div>
              <ul className={styles.ai}>
                {(
                  [
                    ["deep", Brain],
                    ["soil", Sprout],
                    ["weather", CloudSun],
                    ["side", Columns3],
                  ] as const
                ).map(([key, Icon]) => (
                  <li key={key}>
                    <Icon aria-hidden="true" />
                    <span>
                      <strong>{t(`map.${key}Title`)}</strong>
                      <span>{t(`map.${key}Text`)}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className={styles.note}>
                <TriangleAlert aria-hidden="true" />
                <span>{t("map.note")}</span>
              </p>
            </div>
            <LandingMap />
          </div>
        </section>

        {/* 5. Built for agriculture in Pakistan */}
        <section className={`${styles.wrap} ${styles.section}`} id="pakistan" aria-labelledby="pakistan-title">
          <div className={styles.pakHead}>
            <div className={styles.head}>
              <p className={styles.eyebrow}>{t("pakistan.eyebrow")}</p>
              <h2 id="pakistan-title" className={styles.h2}>
                {t("pakistan.title")}
              </h2>
              <p className={styles.lead}>{t("pakistan.lead")}</p>
            </div>
            <p className={styles.urduLine} lang="ur" dir="rtl">
              {t("pakistan.line")}
            </p>
          </div>
          <div className={styles.mosaic}>
            {(
              [
                ["wheat", "/images/landing/pk-wheat.jpg"],
                ["rice", "/images/landing/pk-rice.jpg"],
                ["cotton", "/images/landing/pk-cotton.jpg"],
              ] as const
            ).map(([key, src]) => (
              <figure key={key}>
                <Image src={src} alt={t(`pakistan.${key}`)} fill sizes="(max-width: 760px) 100vw, 400px" />
                <figcaption>{t(`pakistan.${key}`)}</figcaption>
              </figure>
            ))}
          </div>
          <div className={styles.pakistan}>
            <div className={styles.pakistanText}>
              <h3 className={styles.subhead}>{t("pakistan.cropsTitle")}</h3>
              <ul className={styles.crops}>
                {SUPPORTED_CROPS.map((crop) => (
                  <li key={crop} className={styles.crop}>
                    <span className={styles.cropPhoto}>
                      <Image src={`/images/crops/${crop}.jpg`} alt="" fill sizes="96px" />
                    </span>
                    <strong>{tCrops(crop)}</strong>
                    <span lang="ur">{urCrops[crop]}</span>
                  </li>
                ))}
              </ul>
              <p className={styles.small}>{t("pakistan.soilNote")}</p>
              <ul className={styles.facts}>
                <li>
                  <Globe aria-hidden="true" />
                  <span>
                    <strong>{t("pakistan.languageTitle")}</strong>
                    <span>{t("pakistan.languageText")}</span>
                  </span>
                </li>
                <li>
                  <Bell aria-hidden="true" />
                  <span>
                    <strong>{t("pakistan.alertsTitle")}</strong>
                    <span>{t("pakistan.alertsText")}</span>
                  </span>
                </li>
                <li>
                  <Smartphone aria-hidden="true" />
                  <span>
                    <strong>{t("pakistan.phoneTitle")}</strong>
                    <span>{t("pakistan.phoneText")}</span>
                  </span>
                </li>
              </ul>
            </div>
            <LanguageCompare
              label={t("pakistan.compare")}
              englishAlt={t("pakistan.english")}
              urduAlt={t("pakistan.urdu")}
            />
          </div>
        </section>

        {/* 6. FAQ */}
        <section className={`${styles.wrap} ${styles.section}`} id="faq" aria-labelledby="faq-title">
          <div className={styles.split}>
            <div className={styles.head}>
              <p className={styles.eyebrow}>{t("faq.eyebrow")}</p>
              <h2 id="faq-title" className={styles.h2}>
                {t("faq.title")}
              </h2>
            </div>
            <div className={styles.faq}>
              {FAQ.map((key, i) => (
                <details key={key} open={i === 0}>
                  <summary>
                    {t(`faq.${key}Q`)}
                    <ChevronDown aria-hidden="true" />
                  </summary>
                  <p>{t(`faq.${key}A`)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 7. Final call to action */}
        <section className={styles.wrap} aria-labelledby="cta-title">
          <div className={styles.cta}>
            <Image
              className={styles.ctaPhoto}
              src="/images/landing/pk-tractor.jpg"
              alt=""
              fill
              sizes="(max-width: 1240px) 100vw, 1200px"
            />
            <h2 id="cta-title" className={styles.h2}>
              {t("cta.title")}
            </h2>
            <p className={styles.lead}>{t("cta.text")}</p>
            <Link href="/register" className={`${styles.btn} ${styles.btnPrimary}`}>
              {t("cta.button")}
              <ArrowRight className={styles.flip} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.wrap}>
          <div className={styles.footGrid}>
            <div className={styles.footAbout}>
              <Link href="/" className={styles.brand} dir="ltr">
                <Image src={SHIELD} alt="" width={441} height={519} />
                {BRAND_NAME}
              </Link>
              <p>{t("footer.about")}</p>
              <p className={styles.footBadge}>
                <BadgeCheck aria-hidden="true" />
                {t("footer.team")}
              </p>
            </div>
            <div>
              <h2>{t("footer.explore")}</h2>
              <ul>
                <li>
                  <a href="#how">{t("nav.how")}</a>
                </li>
                <li>
                  <a href="#capabilities">{t("nav.capabilities")}</a>
                </li>
                <li>
                  <a href="#map">{t("nav.map")}</a>
                </li>
                <li>
                  <a href="#faq">{t("nav.faq")}</a>
                </li>
              </ul>
            </div>
            <div>
              <h2>{t("footer.legal")}</h2>
              <ul>
                <li>
                  <Link href="/privacy">{t("footer.privacy")}</Link>
                </li>
                <li>
                  <Link href="/terms">{t("footer.terms")}</Link>
                </li>
              </ul>
            </div>
            <div>
              <h2>{t("footer.team")}</h2>
              <ul className={styles.team}>
                {TEAM.map((member) => (
                  <li key={member.email} dir="ltr">
                    <strong>{member.name}</strong>
                    <a href={`mailto:${member.email}`}>
                      <Mail aria-hidden="true" />
                      {member.email}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className={styles.footBase}>
            <span>{t("footer.rights", { year: new Date().getFullYear() })}</span>
            <span>{t("footer.credits")}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
