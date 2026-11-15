import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { supabase } from "../lib/supabaseClient";
import LanguageToggle from "../components/common/LanguageToggle";

const KERALA_PLACES = [
  // Alappuzha
  "Alappuzha",
  "Ambalappuzha",
  "Aroor",
  "Cherthala",
  "Chengannur",
  "Edathua",
  "Haripad",
  "Kayamkulam",
  "Kuttanad",
  "Mavelikkara",
  "Mannar",
  "Muhamma",
  "Thalavady",

  // Ernakulam
  "Ernakulam",
  "Aluva",
  "Angamaly",
  "Edappally",
  "Kakkanad",
  "Kalady",
  "Kalamassery",
  "Kochi",
  "Kothamangalam",
  "Kumbalangi",
  "Muvattupuzha",
  "North Paravur",
  "Perumbavoor",
  "Piravom",
  "Tripunithura",
  "Vypin",

  // Idukki
  "Idukki",
  "Adimali",
  "Devikulam",
  "Kattappana",
  "Kumily",
  "Munnar",
  "Nedumkandam",
  "Peermade",
  "Thodupuzha",
  "Vandiperiyar",

  // Kannur
  "Kannur",
  "Azhikode",
  "Iritty",
  "Koothuparamba",
  "Mattannur",
  "Payyannur",
  "Panoor",
  "Sreekandapuram",
  "Taliparamba",
  "Thalassery",

  // Kasaragod
  "Kasaragod",
  "Kanhangad",
  "Manjeshwar",
  "Nileshwar",
  "Uppala",
  "Bekal",
  "Cheruvathur",
  "Hosdurg",

  // Kollam
  "Kollam",
  "Anchal",
  "Chadayamangalam",
  "Chathannoor",
  "Karunagappally",
  "Kottarakkara",
  "Kundara",
  "Oachira",
  "Paravur",
  "Punalur",
  "Sasthamkotta",

  // Kottayam
  "Kottayam",
  "Changanassery",
  "Ettumanoor",
  "Erattupetta",
  "Kanjirappally",
  "Karukachal",
  "Kumarakom",
  "Manarcadu",
  "Pala",
  "Pampady",
  "Vaikom",

  // Kozhikode
  "Kozhikode",
  "Balussery",
  "Feroke",
  "Koduvally",
  "Koyilandy",
  "Mukkam",
  "Nadapuram",
  "Perambra",
  "Ramanattukara",
  "Thamarassery",
  "Vadakara",

  // Malappuram
  "Malappuram",
  "Areekode",
  "Edappal",
  "Kondotty",
  "Kottakkal",
  "Manjeri",
  "Nilambur",
  "Parappanangadi",
  "Perinthalmanna",
  "Ponnani",
  "Tanur",
  "Tirur",
  "Tirurangadi",
  "Valanchery",
  "Wandoor",

  // Palakkad
  "Palakkad",
  "Alathur",
  "Chittur",
  "Cherpulassery",
  "Mannarkkad",
  "Ottapalam",
  "Pattambi",
  "Shoranur",
  "Vadakkencherry",

  // Pathanamthitta
  "Pathanamthitta",
  "Adoor",
  "Aranmula",
  "Konni",
  "Mallappally",
  "Pandalam",
  "Ranni",
  "Thiruvalla",

  // Thiruvananthapuram
  "Thiruvananthapuram",
  "Attingal",
  "Balaramapuram",
  "Kattakada",
  "Kazhakkoottam",
  "Kilimanoor",
  "Nedumangad",
  "Neyyattinkara",
  "Parassala",
  "Poovar",
  "Varkala",

  // Thrissur
  "Thrissur",
  "Chalakudy",
  "Chavakkad",
  "Guruvayur",
  "Irinjalakuda",
  "Kodungallur",
  "Kunnamkulam",
  "Mala",
  "Mannuthy",
  "Wadakkanchery",

  // Wayanad
  "Wayanad",
  "Kalpetta",
  "Mananthavady",
  "Meppadi",
  "Panamaram",
  "Pulpally",
  "Sultan Bathery",
  "Vythiri",
];

export default function LandingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data?.session) navigate("/app", { replace: true });
    });
  }, [navigate]);

  const [isLogin, setIsLogin] = useState(true);

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    region: "",
  });

  const [placeSearch, setPlaceSearch] = useState("");
  const [showPlaces, setShowPlaces] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const filteredPlaces = KERALA_PLACES.filter((place) =>
    place.toLowerCase().includes(placeSearch.toLowerCase())
  );

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handlePlaceSelect = (place) => {
    setForm({
      ...form,
      region: place,
    });

    setPlaceSearch(place);
    setShowPlaces(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setLoading(true);

    try {
      // ==============================
      // VALIDATION
      // ==============================

      if (!form.email || !form.password) {
        setError(t("auth.errRequired"));
        setLoading(false);
        return;
      }

      if (!isLogin && !form.name) {
        setError(t("auth.errName"));
        setLoading(false);
        return;
      }

      if (!isLogin && !form.region) {
        setError(t("auth.errPlace"));
        setLoading(false);
        return;
      }

      // ==============================
      // LOGIN
      // ==============================

      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email: form.email,
          password: form.password,
        });

        if (error) {
          setError(error.message);
          setLoading(false);
          return;
        }

        navigate("/app");
        return;
      }

      // ==============================
      // SIGN UP
      // ==============================

      const { data, error } = await supabase.auth.signUp({
        email: form.email,
        password: form.password,

        // These values are stored in
        // Supabase Auth metadata.
        //
        // Your Supabase database trigger
        // will use them to create the
        // profiles row automatically.

        options: {
          data: {
            name: form.name,
            region: form.region,
          },
        },
      });

      if (error) {
        setError(error.message);
        setLoading(false);
        return;
      }

      if (!data.user) {
        setError(t("auth.errCreate"));
        setLoading(false);
        return;
      }

      // ==============================
      // IMPORTANT
      // ==============================
      //
      // We DO NOT insert into profiles
      // here.
      //
      // Supabase automatically creates
      // the profile using the database
      // trigger we created earlier.
      //

      // If email confirmation is enabled,
      // there will be no session yet.
      if (!data.session) {
        setError(t("auth.checkEmail"));

        setLoading(false);
        return;
      }

      // User is immediately logged in
      // when email confirmation is disabled.
      navigate("/app");
    } catch (err) {
      console.error("Authentication error:", err);

      setError(t("common.somethingWrongRetry"));

      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-900 via-green-800 to-green-900 flex relative">

      <div className="absolute top-4 right-4 z-10">
        <LanguageToggle variant="light" />
      </div>

      {/* =========================================
          LEFT — BRANDING
      ========================================= */}

      <div className="hidden lg:flex lg:w-1/2 flex-col justify-center px-16 text-white">

        <div className="max-w-lg">

          <h1 className="text-5xl font-bold tracking-tight mb-3 flex items-center gap-3">
            <span className="text-5xl">🌿</span>
            KrishiMitra
          </h1>

          <p className="text-xl text-emerald-200 mb-8 leading-relaxed">
            {t("auth.heroTagline")}
          </p>

        
        </div>

      </div>

      {/* =========================================
          RIGHT — AUTH FORM
      ========================================= */}

      <div className="w-full lg:w-1/2 flex items-center justify-center p-6">

        <div className="w-full max-w-md">

          {/* MOBILE BRANDING */}

          <div className="lg:hidden text-center mb-8">

            <h1 className="text-3xl font-bold text-white flex items-center justify-center gap-2">
              <span>🌿</span>
              KrishiMitra
            </h1>

            <p className="text-emerald-200 text-sm mt-1">
              {t("auth.mobileTagline")}
            </p>

          </div>

          {/* AUTH CARD */}

          <div className="km-rise bg-white rounded-2xl shadow-2xl p-8">

            {/* =========================================
                LOGIN / SIGNUP TOGGLE
            ========================================= */}

            <div className="flex mb-6 bg-gray-100 rounded-lg p-1">

              <button
                type="button"
                onClick={() => {
                  setIsLogin(true);
                  setError("");
                }}
                disabled={loading}
                className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
                  isLogin
                    ? "bg-white text-green-800 shadow-sm"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                {t("auth.loginTab")}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsLogin(false);
                  setError("");
                }}
                disabled={loading}
                className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
                  !isLogin
                    ? "bg-white text-green-800 shadow-sm"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                {t("auth.signupTab")}
              </button>

            </div>

            {/* =========================================
                TITLE
            ========================================= */}

            <h2 className="text-xl font-semibold text-gray-800 mb-1">
              {isLogin ? t("auth.welcomeBack") : t("auth.createTitle")}
            </h2>

            <p className="text-sm text-gray-500 mb-6">
              {isLogin ? t("auth.loginSubtitle") : t("auth.signupSubtitle")}
            </p>

            {/* =========================================
                ERROR MESSAGE
            ========================================= */}

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg px-3 py-2 mb-4">
                {error}
              </div>
            )}

            {/* =========================================
                FORM
            ========================================= */}

            <form
              onSubmit={handleSubmit}
              className="space-y-4"
            >

              {/* =========================================
                  NAME
              ========================================= */}

              {!isLogin && (
                <div>

                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t("auth.fullName")}
                  </label>

                  <input
                    type="text"
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder={t("auth.namePlaceholder")}
                    disabled={loading}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none disabled:bg-gray-100"
                  />

                </div>
              )}

              {/* =========================================
                  EMAIL
              ========================================= */}

              <div>

                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t("auth.email")}
                </label>

                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="you@example.com"
                  disabled={loading}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none disabled:bg-gray-100"
                />

              </div>

              {/* =========================================
                  PASSWORD
              ========================================= */}

              <div>

                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t("auth.password")}
                </label>

                <input
                  type="password"
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  disabled={loading}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none disabled:bg-gray-100"
                />

              </div>

              {/* =========================================
                  SEARCHABLE PLACE
              ========================================= */}

              {!isLogin && (
                <div className="relative">

                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t("auth.place")}
                  </label>

                  <input
                    type="text"
                    value={placeSearch}
                    onChange={(e) => {
                      const value = e.target.value;

                      setPlaceSearch(value);

                      // Clear selected region if
                      // the user starts typing again.
                      setForm((previous) => ({
                        ...previous,
                        region: "",
                      }));

                      setShowPlaces(true);
                    }}
                    onFocus={() => setShowPlaces(true)}
                    placeholder={t("auth.placeSearch")}
                    disabled={loading}
                    autoComplete="off"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none disabled:bg-gray-100"
                  />

                  {/* SEARCH RESULTS */}

                  {showPlaces && placeSearch && (
                    <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-52 overflow-y-auto">

                      {filteredPlaces.length > 0 ? (
                        filteredPlaces.map((place) => (
                          <button
                            key={place}
                            type="button"
                            onClick={() =>
                              handlePlaceSelect(place)
                            }
                            className="w-full text-left px-3 py-2.5 text-sm text-gray-700 hover:bg-green-50 hover:text-green-800 transition-colors"
                          >
                            📍 {place}
                          </button>
                        ))
                      ) : (
                        <div className="px-3 py-3 text-sm text-gray-500">
                          {t("auth.noPlaces")}
                        </div>
                      )}

                    </div>
                  )}

          

                </div>
              )}

              {/* =========================================
                  SUBMIT BUTTON
              ========================================= */}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-green-700 hover:bg-green-800 disabled:bg-green-500 disabled:cursor-not-allowed text-white font-medium rounded-lg px-4 py-2.5 text-sm transition-colors"
              >
                {loading
                  ? t("common.pleaseWait")
                  : isLogin
                    ? t("auth.signIn")
                    : t("auth.createAccount")}
              </button>

            </form>

          </div>

          {/* FOOTER */}

          <p className="text-center text-emerald-300 text-xs mt-6">
            {t("auth.footer")} 🇮🇳
          </p>

        </div>

      </div>

    </div>
  );
}