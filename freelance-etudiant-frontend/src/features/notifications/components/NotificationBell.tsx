"use client";

import { BadgeCompteur, NotificationAnimation } from "@/components/ui/motion/NotificationAnimation";
import { DropdownTransition } from "@/components/ui/motion/DropdownTransition";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  Bell,
  CheckCheck,
  ChevronRight,
  X,
  ClipboardList,
  MessageCircle,
  Package,
  Wallet,
  Star,
  ThumbsUp,
} from "lucide-react";

import { api, lienInterneSur } from "@/lib/api";
import type { NotificationItem } from "@/types/notifications";
import { useSocket } from "@/lib/socket-context";
import { etiquetteIntl } from "@/i18n/config";
import { useFormats } from "@/i18n/use-formats";

/**
 * Le type vient du catalogue central de types du projet
 * (@/types/notifications) : meme structure que l'entite Notification du
 * backend, meme union TypeNotification. Le composant ne manipule
 * QUE des notifications provenant du systeme de notifications
 * (GET /notifications, socket notification:nouvelle) -- jamais
 * des messages.
 */
type Notification = NotificationItem;

type Traducteur = (
  cle: "bell.justNow" | "bell.minutesAgo" | "bell.hoursAgo" | "bell.daysAgo",
  valeurs?: { count: number },
) => string;

function formatDate(
  date: string,
  t: Traducteur,
  locale: Parameters<typeof etiquetteIntl>[0],
) {
  const valeur = new Date(date);
  if (Number.isNaN(valeur.getTime())) {
    return "";
  }
  const maintenant = Date.now();
  const difference = maintenant - valeur.getTime();
  const minutes = Math.floor(difference / 60000);
  if (minutes < 1) {
    return t("bell.justNow");
  }
  if (minutes < 60) {
    return t("bell.minutesAgo", { count: minutes });
  }
  const heures = Math.floor(minutes / 60);
  if (heures < 24) {
    return t("bell.hoursAgo", { count: heures });
  }
  const jours = Math.floor(heures / 24);
  if (jours < 7) {
    return t("bell.daysAgo", { count: jours });
  }
  return valeur.toLocaleDateString(etiquetteIntl(locale), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function getIcon(type: string) {
  const valeur = type.toLowerCase();
  let Icone = Bell;
  if (valeur.includes("candidature")) Icone = ClipboardList;
  else if (valeur.includes("message")) Icone = MessageCircle;
  else if (valeur.includes("livraison")) Icone = Package;
  else if (valeur.includes("paiement")) Icone = Wallet;
  else if (valeur.includes("evaluation") || valeur.includes("évaluation")) Icone = Star;
  else if (valeur.includes("commentaire")) Icone = MessageCircle;
  else if (valeur.includes("reaction") || valeur.includes("réaction")) Icone = ThumbsUp;
  return <Icone size={16} aria-hidden="true" />;
}

export function NotificationBell() {
  const t = useTranslations("notifications");
  const { locale } = useFormats();
  const [total, setTotal] = useState(0);
  // Compte les notifications reçues en direct : déclenche l'animation de la
  // cloche, jamais le simple chargement de la page.
  const [arrivees, setArrivees] = useState(0);

  const [ouvert, setOuvert] = useState(false);

  const [notifications, setNotifications] =
    useState<Notification[]>([]);

  const [chargement, setChargement] =
    useState(false);

  const { socket } = useSocket();

  const containerRef =
    useRef<HTMLDivElement>(null);

  /**
   * ==========================================================
   * COMPTEUR INITIAL
   * ==========================================================
   *
   * On conserve exactement ton endpoint actuel.
   */

  useEffect(() => {
    let annule = false;

    api
      .get<{ total: number }>(
        "/notifications/non-lues/compteur",
      )
      .then((res) => {
        if (!annule) {
          setTotal(res.total);
        }
      })
      .catch(() => {});

    return () => {
      annule = true;
    };
  }, []);

  /**
   * ==========================================================
   * SOCKET.IO — NOUVELLE NOTIFICATION
   * ==========================================================
   *
   * Deux evenements DISTINCTS pousses par le backend :
   *
   * - notification:compteur -> met a jour le badge 🔔
   * - notification:nouvelle -> insere la notification dans le
   *   panneau s'il est deja ouvert (source : backend, apres
   *   enregistrement en base -- jamais derivee des messages).
   */

  useEffect(() => {
    if (!socket) return;

    function onCompteur(payload: {
      total: number;
    }) {
      setTotal(payload.total);
    }

    socket.on(
      "notification:compteur",
      onCompteur,
    );

    return () => {
      socket.off(
        "notification:compteur",
        onCompteur,
      );
    };
  }, [socket]);

  useEffect(() => {
    if (!socket) return;

    function onNouvelle(notification: Notification) {
      setArrivees((n) => n + 1);
      setNotifications((ancien) =>
        ancien.some((item) => item.id === notification.id)
          ? ancien
          : [notification, ...ancien].slice(0, 8),
      );
    }

    socket.on(
      "notification:nouvelle",
      onNouvelle,
    );

    return () => {
      socket.off(
        "notification:nouvelle",
        onNouvelle,
      );
    };
  }, [socket]);

  /**
   * ==========================================================
   * CHARGER LES NOTIFICATIONS
   * ==========================================================
   *
   * Le panneau est chargé uniquement lorsqu'on l'ouvre.
   */

  async function chargerNotifications() {
    setChargement(true);

    try {
      const res =
        await api.get<Notification[]>(
          "/notifications",
        );

      setNotifications(
        Array.isArray(res)
          ? res.slice(0, 8)
          : [],
      );
    } catch (error) {
      console.error(
        "Erreur chargement notifications :",
        error,
      );
    } finally {
      setChargement(false);
    }
  }

  /**
   * ==========================================================
   * OUVRIR / FERMER
   * ==========================================================
   */

  async function toggleNotifications() {
    const prochainEtat = !ouvert;

    setOuvert(prochainEtat);

    if (prochainEtat) {
      await chargerNotifications();
    }
  }

  /**
   * ==========================================================
   * CLIC À L'EXTÉRIEUR
   * ==========================================================
   */

  useEffect(() => {
    function handleClickOutside(
      event: MouseEvent,
    ) {
      if (
        containerRef.current &&
        !containerRef.current.contains(
          event.target as Node,
        )
      ) {
        setOuvert(false);
      }
    }

    function handleEscape(
      event: KeyboardEvent,
    ) {
      if (event.key === "Escape") {
        setOuvert(false);
      }
    }

    document.addEventListener(
      "mousedown",
      handleClickOutside,
    );

    document.addEventListener(
      "keydown",
      handleEscape,
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleClickOutside,
      );

      document.removeEventListener(
        "keydown",
        handleEscape,
      );
    };
  }, []);

  /**
   * ==========================================================
   * MARQUER UNE NOTIFICATION COMME LUE
   * ==========================================================
   *
   * On met à jour l'interface immédiatement.
   */

  async function marquerCommeLue(
    notification: Notification,
  ) {
    if (notification.estLue) {
      return;
    }

    setNotifications((ancien) =>
      ancien.map((item) =>
        item.id === notification.id
          ? {
              ...item,
              estLue: true,
            }
          : item,
      ),
    );

    setTotal((ancien) =>
      Math.max(0, ancien - 1),
    );

    try {
      await api.patch(
        `/notifications/${notification.id}/lue`,
        {},
      );
    } catch (error) {
      console.error(
        "Erreur marquage notification :",
        error,
      );

      /**
       * En cas d'erreur, on recharge
       * le compteur réel.
       */
      api
        .get<{ total: number }>(
          "/notifications/non-lues/compteur",
        )
        .then((res) => {
          setTotal(res.total);
        })
        .catch(() => {});
    }
  }

  /**
   * ==========================================================
   * TOUT MARQUER COMME LU
   * ==========================================================
   */

  async function marquerToutCommeLu() {
    if (total === 0) {
      return;
    }

    setNotifications((ancien) =>
      ancien.map((item) => ({
        ...item,
        estLue: true,
      })),
    );

    setTotal(0);

    try {
      await api.patch(
        "/notifications/lire-tout",
        {},
      );
    } catch (error) {
      console.error(
        "Erreur marquage notifications :",
        error,
      );

      /**
       * Récupération du vrai compteur
       * si l'appel échoue.
       */
      api
        .get<{ total: number }>(
          "/notifications/non-lues/compteur",
        )
        .then((res) => {
          setTotal(res.total);
        })
        .catch(() => {});
    }
  }

  /**
   * ==========================================================
   * RENDU
   * ==========================================================
   */

  return (
    <div
      ref={containerRef}
      className="relative"
    >
      {/* =====================================================
          BOUTON NOTIFICATION
      ===================================================== */}

      <button
        type="button"
        onClick={
          toggleNotifications
        }
        title={t("bell.title")}
        aria-label={
          total > 0
            ? t("bell.ariaUnread", { count: total })
            : t("bell.title")
        }
        aria-expanded={ouvert}
        aria-haspopup="dialog"
        className={`
          presse
          relative
          flex
          h-9
          w-9
          items-center
          justify-center
          rounded-lg

          ${
            ouvert
              ? "bg-ink/10 text-ink"
              : "text-ink-soft hover:bg-ink/5 hover:text-ink"
          }
        `}
      >
        <NotificationAnimation signal={arrivees}>
          <Bell
            size={18}
            strokeWidth={
              total > 0 ? 2.4 : 2
            }
          />
        </NotificationAnimation>

        {/* Badge */}

        {total > 0 && (
          <BadgeCompteur
            total={total}
            className="
              absolute
              right-0.5
              top-0.5
              flex
              h-4
              min-w-4
              items-center
              justify-center
              rounded-full
              bg-brique
              px-1
              tabular-nums
              text-[0.625rem]
              font-bold
              leading-none
              text-paper-light
              ring-2
              ring-paper
            "
          >
            {total > 9
              ? "9+"
              : total}
          </BadgeCompteur>
        )}
      </button>

      {/* =====================================================
          PANNEAU FLOTTANT
      ===================================================== */}

      <DropdownTransition
        ouvert={ouvert}
        role="dialog"
        aria-label={t("bell.title")}
        className="
          origin-top-right
          absolute
          right-0
          top-full
          z-[100]
          mt-3
          w-[calc(100vw-2rem)]
          max-w-[390px]
          overflow-hidden
          rounded-lg
          border
          border-ink/10
          bg-paper
          shadow-2xl
          ring-1
          ring-black/5
        "
      >
          {/* =================================================
              HEADER
          ================================================= */}

          <div
            className="
              flex
              items-center
              justify-between
              border-b
              border-ink/10
              px-4
              py-3.5
            "
          >
            <div>
              <div
                className="
                  flex
                  items-center
                  gap-2
                "
              >
                <h2
                  className="
                    text-sm
                    font-semibold
                    text-ink
                  "
                >
                  {t("bell.title")}
                </h2>

                {total > 0 && (
                  <span
                    className="
                      rounded-full
                      bg-brique/10
                      px-2
                      py-0.5
                      tabular-nums
                      text-[0.625rem]
                      font-semibold
                      text-brique
                    "
                  >
                    {total}
                  </span>
                )}
              </div>

              <p
                className="
                  mt-0.5
                  text-[0.65rem]
                  text-ink-soft
                "
              >
                {t("bell.latest")}
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                setOuvert(false)
              }
              aria-label={t("bell.close")}
              className="
                flex
                h-8
                w-8
                items-center
                justify-center
                rounded-full
                text-ink-soft
                transition-colors
                hover:bg-ink/5
                hover:text-ink
              "
            >
              <X size={16} />
            </button>
          </div>

          {/* =================================================
              ACTION TOUT LIRE
          ================================================= */}

          {total > 0 && (
            <div
              className="
                flex
                justify-end
                border-b
                border-ink/5
                px-4
                py-2
              "
            >
              <button
                type="button"
                onClick={
                  marquerToutCommeLu
                }
                className="
                  flex
                  items-center
                  gap-1.5
                  text-[0.65rem]
                  font-medium
                  text-ink-soft
                  transition-colors
                  hover:text-ink
                "
              >
                <CheckCheck
                  size={14}
                />

                {t("bell.markAllRead")}
              </button>
            </div>
          )}

          {/* =================================================
              LISTE
          ================================================= */}

          <div
            className="
              max-h-[430px]
              overflow-y-auto
            "
          >
            {chargement ? (
              <div
                className="
                  flex
                  min-h-[180px]
                  items-center
                  justify-center
                "
              >
                <div
                  className="
                    h-6
                    w-6
                    motion-safe:animate-spin
                    rounded-full
                    border-2
                    border-ink/10
                    border-t-ink
                  "
                />
              </div>
            ) : notifications.length ===
              0 ? (
              <div
                className="
                  px-5
                  py-10
                  text-center
                "
              >
                <div
                  className="
                    mx-auto
                    mb-3
                    flex
                    h-12
                    w-12
                    items-center
                    justify-center
                    rounded-full
                    bg-ink/5
                  "
                >
                  <Bell
                    size={20}
                    className="
                      text-ink-soft/85
                    "
                  />
                </div>

                <p
                  className="
                    text-sm
                    font-medium
                    text-ink
                  "
                >
                  {t("bell.emptyTitle")}
                </p>

                <p
                  className="
                    mt-1
                    text-xs
                    text-ink-soft
                  "
                >
                  {t("bell.emptyText")}
                </p>
              </div>
            ) : (
              <div className="cascade">
                {notifications.map(
                  (notification) => {
                    const contenu = (
                      <>
                        {/* Icône */}

                        <div
                          className={`
                            flex
                            h-9
                            w-9
                            shrink-0
                            items-center
                            justify-center
                            rounded-full
                            text-base

                            ${
                              notification.estLue
                                ? "bg-ink/5"
                                : "bg-ocre/10"
                            }
                          `}
                        >
                          {getIcon(
                            notification.type,
                          )}
                        </div>

                        {/* Texte */}

                        <div className="min-w-0 flex-1">
                          <div
                            className="
                              flex
                              items-start
                              gap-2
                            "
                          >
                            <p
                              className={`
                                flex-1
                                text-xs
                                leading-5

                                ${
                                  notification.estLue
                                    ? "font-medium text-ink-soft"
                                    : "font-semibold text-ink"
                                }
                              `}
                            >
                              {
                                notification.titre
                              }
                            </p>

                            {!notification.estLue && (
                              <span
                                className="
                                  mt-1.5
                                  h-2
                                  w-2
                                  shrink-0
                                  rounded-full
                                  bg-brique
                                "
                              />
                            )}
                          </div>

                          <p
                            className="
                              mt-0.5
                              line-clamp-2
                              text-[0.6875rem]
                              leading-4
                              text-ink-soft
                            "
                          >
                            {
                              notification.message
                            }
                          </p>

                          <p
                            className="
                              mt-1.5
                              tabular-nums
                              text-[0.625rem]
                              text-ink-soft/85
                            "
                          >
                            {formatDate(
                              notification.dateCreation,
                              t as Traducteur,
                              locale,
                            )}
                          </p>
                        </div>
                      </>
                    );

                    const lienSur = lienInterneSur(
                      notification.lienUrl,
                    );
                    if (lienSur) {
                      return (
                        <Link
                          key={
                            notification.id
                          }
                          href={lienSur}
                          onClick={() =>
                            marquerCommeLue(
                              notification,
                            )
                          }
                          className={`
                            flex
                            gap-3
                            border-b
                            border-ink/5
                            px-4
                            py-3
                            text-left
                            transition-colors

                            ${
                              notification.estLue
                                ? "hover:bg-ink/[0.025]"
                                : "bg-ocre/[0.025] hover:bg-ocre/[0.05]"
                            }
                          `}
                        >
                          {contenu}
                        </Link>
                      );
                    }

                    return (
                      <button
                        key={
                          notification.id
                        }
                        type="button"
                        onClick={() =>
                          marquerCommeLue(
                            notification,
                          )
                        }
                        className={`
                          flex
                          w-full
                          gap-3
                          border-b
                          border-ink/5
                          px-4
                          py-3
                          text-left
                          transition-colors

                          ${
                            notification.estLue
                              ? "hover:bg-ink/[0.025]"
                              : "bg-ocre/[0.025] hover:bg-ocre/[0.05]"
                          }
                        `}
                      >
                        {contenu}
                      </button>
                    );
                  },
                )}
              </div>
            )}
          </div>

          {/* =================================================
              FOOTER
          ================================================= */}

          <div
            className="
              border-t
              border-ink/10
              p-2
            "
          >
            <Link
              href="/tableau-de-bord/notifications"
              onClick={() =>
                setOuvert(false)
              }
              className="
                flex
                w-full
                items-center
                justify-center
                gap-1.5
                rounded-lg
                px-3
                py-2.5
                text-xs
                font-medium
                text-ink-soft
                transition-colors
                hover:bg-ink/5
                hover:text-ink
              "
            >
              {t("bell.seeAll")}

              <ChevronRight
                size={14}
              />
            </Link>
          </div>
      </DropdownTransition>
    </div>
  );
}
