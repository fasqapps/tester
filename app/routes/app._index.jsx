import { useEffect, useMemo, useRef, useState } from "react";
import { useFetcher, useLoaderData, useRouteError } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";

const METAFIELD_NAMESPACE = "redirect_rules";
const METAFIELD_KEY = "country_redirects";
const MARKETS_METAFIELD_KEY = "shopify_markets_enabled";
const AUTO_REDIRECT_METAFIELD_KEY = "auto_redirect_enabled";

const createEmptyRule = () => ({
  countries: [],
  url: "",
  enabled: true,
  preserveRelative: false,
});

const sanitizeRules = (rules) => {
  if (!Array.isArray(rules)) {
    return [];
  }

  return rules
    .map((rule) => {
      const countries = Array.isArray(rule?.countries)
        ? rule.countries
            .map((country) =>
              typeof country === "string" ? country.trim().toUpperCase() : "",
            )
            .filter(Boolean)
        : [];
      const url = typeof rule?.url === "string" ? rule.url.trim() : "";
      const enabled = typeof rule?.enabled === "boolean" ? rule.enabled : true;
      const preserveRelative = typeof rule?.preserveRelative === "boolean" ? rule.preserveRelative : false;

      if (countries.length === 0 || url.length === 0) {
        return null;
      }

      return {
        countries: [...new Set(countries)],
        url,
        enabled,
        preserveRelative,
      };
    })
    .filter(Boolean);
};

const parseBooleanMetafield = (value) => {
  if (value === true || value === "true") {
    return true;
  }

  if (value === false || value === "false") {
    return false;
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed === true;
    } catch (error) {
      return false;
    }
  }

  return false;
};

const parseMetafieldValue = (value) => {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value);
    return sanitizeRules(parsed);
  } catch (error) {
    return [];
  }
};

const tableStyles = {
  container: {
    width: "100%",
    overflowX: "auto",
    backgroundColor: "#ffffff",
    borderRadius: "16px",
    border: "1px solid #e8eaed",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.06)",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
  },
  headerCell: {
    textAlign: "left",
    borderBottom: "1px solid #e8eaed",
    padding: "18px 20px",
    fontWeight: 600,
    fontSize: "12px",
    color: "#5f6368",
    backgroundColor: "#fafbfc",
    textTransform: "uppercase",
    letterSpacing: "0.8px",
  },
  cell: {
    borderBottom: "1px solid #f1f3f4",
    padding: "18px 20px",
    verticalAlign: "middle",
    fontSize: "14px",
    color: "#3c4043",
  },
  select: {
    width: "100%",
    minHeight: "160px",
    padding: "10px 12px",
    borderRadius: "10px",
    border: "1px solid #dadce0",
    backgroundColor: "#ffffff",
    fontSize: "14px",
    color: "#3c4043",
    transition: "border-color 0.2s ease",
  },
  input: {
    width: "100%",
    padding: "10px 14px",
    borderRadius: "10px",
    border: "1px solid #dadce0",
    fontSize: "14px",
    color: "#3c4043",
    transition: "border-color 0.2s ease, box-shadow 0.2s ease",
  },
  actionsCell: {
    display: "flex",
    gap: "8px",
    flexWrap: "wrap",
  },
  helperText: {
    marginTop: "8px",
    fontSize: "12px",
    color: "#5f6368",
    lineHeight: "1.5",
  },
  emptyState: {
    color: "#5f6368",
    fontSize: "14px",
    fontWeight: 400,
  },
};

// Toggle Switch Component
const ToggleSwitch = ({ checked, onChange, disabled = false }) => {
  return (
    <label style={{
      position: "relative",
      display: "inline-block",
      width: "48px",
      height: "26px",
      cursor: disabled ? "not-allowed" : "pointer",
      opacity: disabled ? 0.5 : 1,
    }}>
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        style={{ opacity: 0, width: 0, height: 0 }}
      />
      <span style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: checked ? "#1a73e8" : "#dadce0",
        borderRadius: "26px",
        transition: "background-color 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
        boxShadow: checked ? "0 1px 3px rgba(26, 115, 232, 0.3)" : "0 1px 2px rgba(0, 0, 0, 0.1)",
      }}>
        <span style={{
          position: "absolute",
          content: "",
          height: "20px",
          width: "20px",
          left: checked ? "25px" : "3px",
          bottom: "3px",
          backgroundColor: "#ffffff",
          borderRadius: "50%",
          transition: "left 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
          boxShadow: "0 2px 4px rgba(0, 0, 0, 0.15)",
        }} />
      </span>
    </label>
  );
};

// TableRow component to handle hover state
const TableRow = ({ rule, index, onEdit, onDelete, onToggleEnabled, onTogglePreserveRelative, countryOptions }) => {
  const [isHovered, setIsHovered] = useState(false);
  
  return (
    <tr 
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        backgroundColor: isHovered ? "#f8f9fa" : "#ffffff",
        transition: "background-color 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
      }}
    >
      <td style={{ ...tableStyles.cell, fontWeight: 600, color: "#80868b", fontSize: "13px" }}>
        {index + 1}
      </td>
      <td style={tableStyles.cell}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
          {rule.countries.map((code) => {
            const country = countryOptions.find((c) => c.code === code);
            return (
              <span
                key={code}
                style={{
                  padding: "6px 12px",
                  backgroundColor: "#e8f0fe",
                  border: "1px solid #d2e3fc",
                  borderRadius: "8px",
                  fontSize: "12px",
                  color: "#1967d2",
                  fontWeight: 500,
                  transition: "all 0.2s ease",
                }}
              >
                {country?.name || code}
              </span>
            );
          })}
        </div>
      </td>
      <td style={tableStyles.cell}>
        <a
          href={rule.url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            color: "#1a73e8",
            textDecoration: "none",
            wordBreak: "break-all",
            fontWeight: 500,
            transition: "color 0.2s ease",
          }}
          onMouseEnter={(e) => {
            e.target.style.color = "#1557b0";
            e.target.style.textDecoration = "underline";
          }}
          onMouseLeave={(e) => {
            e.target.style.color = "#1a73e8";
            e.target.style.textDecoration = "none";
          }}
        >
          {rule.url}
        </a>
      </td>
      <td style={{ ...tableStyles.cell, textAlign: "center" }}>
        <ToggleSwitch
          checked={rule.enabled}
          onChange={() => onToggleEnabled(index)}
        />
      </td>
      <td style={{ ...tableStyles.cell, textAlign: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
          <ToggleSwitch
            checked={rule.preserveRelative}
            onChange={() => onTogglePreserveRelative(index)}
          />
          <span style={{ fontSize: "11px", color: "#5f6368", textAlign: "center", fontWeight: 500 }}>
            {rule.preserveRelative ? "Enabled" : "Disabled"}
          </span>
        </div>
      </td>
      <td style={{ ...tableStyles.cell, textAlign: "center" }}>
        <div style={{ display: "flex", gap: "8px", justifyContent: "center" }}>
          <button
            type="button"
            onClick={() => onEdit(index)}
            onMouseEnter={(e) => {
              e.target.style.backgroundColor = "#f8f9fa";
              e.target.style.borderColor = "#dadce0";
              e.target.style.boxShadow = "0 1px 3px rgba(0, 0, 0, 0.1)";
            }}
            onMouseLeave={(e) => {
              e.target.style.backgroundColor = "#ffffff";
              e.target.style.borderColor = "#dadce0";
              e.target.style.boxShadow = "0 1px 2px rgba(0, 0, 0, 0.05)";
            }}
            style={{
              padding: "8px 18px",
              borderRadius: "8px",
              border: "1px solid #dadce0",
              backgroundColor: "#ffffff",
              color: "#3c4043",
              cursor: "pointer",
              fontSize: "13px",
              fontWeight: 500,
              transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
              boxShadow: "0 1px 2px rgba(0, 0, 0, 0.05)",
            }}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => onDelete(index)}
            onMouseEnter={(e) => {
              e.target.style.backgroundColor = "#ea4335";
              e.target.style.color = "#ffffff";
              e.target.style.boxShadow = "0 2px 4px rgba(234, 67, 53, 0.3)";
            }}
            onMouseLeave={(e) => {
              e.target.style.backgroundColor = "#ffffff";
              e.target.style.color = "#ea4335";
              e.target.style.boxShadow = "0 1px 2px rgba(0, 0, 0, 0.05)";
            }}
            style={{
              padding: "8px 18px",
              borderRadius: "8px",
              border: "1px solid #ea4335",
              backgroundColor: "#ffffff",
              color: "#ea4335",
              cursor: "pointer",
              fontSize: "13px",
              fontWeight: 500,
              transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
              boxShadow: "0 1px 2px rgba(0, 0, 0, 0.05)",
            }}
          >
            Delete
          </button>
        </div>
      </td>
    </tr>
  );
};

const countryOptions = [
  { code: "AF", name: "Afghanistan" },
  { code: "AX", name: "Åland Islands" },
  { code: "AL", name: "Albania" },
  { code: "DZ", name: "Algeria" },
  { code: "AS", name: "American Samoa" },
  { code: "AD", name: "Andorra" },
  { code: "AO", name: "Angola" },
  { code: "AI", name: "Anguilla" },
  { code: "AQ", name: "Antarctica" },
  { code: "AG", name: "Antigua and Barbuda" },
  { code: "AR", name: "Argentina" },
  { code: "AM", name: "Armenia" },
  { code: "AW", name: "Aruba" },
  { code: "AU", name: "Australia" },
  { code: "AT", name: "Austria" },
  { code: "AZ", name: "Azerbaijan" },
  { code: "BS", name: "Bahamas" },
  { code: "BH", name: "Bahrain" },
  { code: "BD", name: "Bangladesh" },
  { code: "BB", name: "Barbados" },
  { code: "BY", name: "Belarus" },
  { code: "BE", name: "Belgium" },
  { code: "BZ", name: "Belize" },
  { code: "BJ", name: "Benin" },
  { code: "BM", name: "Bermuda" },
  { code: "BT", name: "Bhutan" },
  { code: "BO", name: "Bolivia" },
  { code: "BQ", name: "Bonaire, Sint Eustatius and Saba" },
  { code: "BA", name: "Bosnia and Herzegovina" },
  { code: "BW", name: "Botswana" },
  { code: "BV", name: "Bouvet Island" },
  { code: "BR", name: "Brazil" },
  { code: "IO", name: "British Indian Ocean Territory" },
  { code: "BN", name: "Brunei Darussalam" },
  { code: "BG", name: "Bulgaria" },
  { code: "BF", name: "Burkina Faso" },
  { code: "BI", name: "Burundi" },
  { code: "CV", name: "Cabo Verde" },
  { code: "KH", name: "Cambodia" },
  { code: "CM", name: "Cameroon" },
  { code: "CA", name: "Canada" },
  { code: "KY", name: "Cayman Islands" },
  { code: "CF", name: "Central African Republic" },
  { code: "TD", name: "Chad" },
  { code: "CL", name: "Chile" },
  { code: "CN", name: "China" },
  { code: "CX", name: "Christmas Island" },
  { code: "CC", name: "Cocos (Keeling) Islands" },
  { code: "CO", name: "Colombia" },
  { code: "KM", name: "Comoros" },
  { code: "CD", name: "Congo, Democratic Republic of the" },
  { code: "CG", name: "Congo, Republic of the" },
  { code: "CK", name: "Cook Islands" },
  { code: "CR", name: "Costa Rica" },
  { code: "CI", name: "Côte d’Ivoire" },
  { code: "HR", name: "Croatia" },
  { code: "CU", name: "Cuba" },
  { code: "CW", name: "Curaçao" },
  { code: "CY", name: "Cyprus" },
  { code: "CZ", name: "Czechia" },
  { code: "DK", name: "Denmark" },
  { code: "DJ", name: "Djibouti" },
  { code: "DM", name: "Dominica" },
  { code: "DO", name: "Dominican Republic" },
  { code: "EC", name: "Ecuador" },
  { code: "EG", name: "Egypt" },
  { code: "SV", name: "El Salvador" },
  { code: "GQ", name: "Equatorial Guinea" },
  { code: "ER", name: "Eritrea" },
  { code: "EE", name: "Estonia" },
  { code: "SZ", name: "Eswatini" },
  { code: "ET", name: "Ethiopia" },
  { code: "FK", name: "Falkland Islands" },
  { code: "FO", name: "Faroe Islands" },
  { code: "FJ", name: "Fiji" },
  { code: "FI", name: "Finland" },
  { code: "FR", name: "France" },
  { code: "GF", name: "French Guiana" },
  { code: "PF", name: "French Polynesia" },
  { code: "TF", name: "French Southern Territories" },
  { code: "GA", name: "Gabon" },
  { code: "GM", name: "Gambia" },
  { code: "GE", name: "Georgia" },
  { code: "DE", name: "Germany" },
  { code: "GH", name: "Ghana" },
  { code: "GI", name: "Gibraltar" },
  { code: "GR", name: "Greece" },
  { code: "GL", name: "Greenland" },
  { code: "GD", name: "Grenada" },
  { code: "GP", name: "Guadeloupe" },
  { code: "GU", name: "Guam" },
  { code: "GT", name: "Guatemala" },
  { code: "GG", name: "Guernsey" },
  { code: "GN", name: "Guinea" },
  { code: "GW", name: "Guinea-Bissau" },
  { code: "GY", name: "Guyana" },
  { code: "HT", name: "Haiti" },
  { code: "HM", name: "Heard Island and McDonald Islands" },
  { code: "VA", name: "Holy See" },
  { code: "HN", name: "Honduras" },
  { code: "HK", name: "Hong Kong" },
  { code: "HU", name: "Hungary" },
  { code: "IS", name: "Iceland" },
  { code: "IN", name: "India" },
  { code: "ID", name: "Indonesia" },
  { code: "IR", name: "Iran" },
  { code: "IQ", name: "Iraq" },
  { code: "IE", name: "Ireland" },
  { code: "IM", name: "Isle of Man" },
  { code: "IL", name: "Israel" },
  { code: "IT", name: "Italy" },
  { code: "JM", name: "Jamaica" },
  { code: "JP", name: "Japan" },
  { code: "JE", name: "Jersey" },
  { code: "JO", name: "Jordan" },
  { code: "KZ", name: "Kazakhstan" },
  { code: "KE", name: "Kenya" },
  { code: "KI", name: "Kiribati" },
  { code: "KP", name: "Korea, Democratic People's Republic of" },
  { code: "KR", name: "Korea, Republic of" },
  { code: "KW", name: "Kuwait" },
  { code: "KG", name: "Kyrgyzstan" },
  { code: "LA", name: "Lao People's Democratic Republic" },
  { code: "LV", name: "Latvia" },
  { code: "LB", name: "Lebanon" },
  { code: "LS", name: "Lesotho" },
  { code: "LR", name: "Liberia" },
  { code: "LY", name: "Libya" },
  { code: "LI", name: "Liechtenstein" },
  { code: "LT", name: "Lithuania" },
  { code: "LU", name: "Luxembourg" },
  { code: "MO", name: "Macao" },
  { code: "MG", name: "Madagascar" },
  { code: "MW", name: "Malawi" },
  { code: "MY", name: "Malaysia" },
  { code: "MV", name: "Maldives" },
  { code: "ML", name: "Mali" },
  { code: "MT", name: "Malta" },
  { code: "MH", name: "Marshall Islands" },
  { code: "MQ", name: "Martinique" },
  { code: "MR", name: "Mauritania" },
  { code: "MU", name: "Mauritius" },
  { code: "YT", name: "Mayotte" },
  { code: "MX", name: "Mexico" },
  { code: "FM", name: "Micronesia" },
  { code: "MD", name: "Moldova" },
  { code: "MC", name: "Monaco" },
  { code: "MN", name: "Mongolia" },
  { code: "ME", name: "Montenegro" },
  { code: "MS", name: "Montserrat" },
  { code: "MA", name: "Morocco" },
  { code: "MZ", name: "Mozambique" },
  { code: "MM", name: "Myanmar" },
  { code: "NA", name: "Namibia" },
  { code: "NR", name: "Nauru" },
  { code: "NP", name: "Nepal" },
  { code: "NL", name: "Netherlands" },
  { code: "NC", name: "New Caledonia" },
  { code: "NZ", name: "New Zealand" },
  { code: "NI", name: "Nicaragua" },
  { code: "NE", name: "Niger" },
  { code: "NG", name: "Nigeria" },
  { code: "NU", name: "Niue" },
  { code: "NF", name: "Norfolk Island" },
  { code: "MK", name: "North Macedonia" },
  { code: "MP", name: "Northern Mariana Islands" },
  { code: "NO", name: "Norway" },
  { code: "OM", name: "Oman" },
  { code: "PK", name: "Pakistan" },
  { code: "PW", name: "Palau" },
  { code: "PS", name: "Palestine, State of" },
  { code: "PA", name: "Panama" },
  { code: "PG", name: "Papua New Guinea" },
  { code: "PY", name: "Paraguay" },
  { code: "PE", name: "Peru" },
  { code: "PH", name: "Philippines" },
  { code: "PN", name: "Pitcairn" },
  { code: "PL", name: "Poland" },
  { code: "PT", name: "Portugal" },
  { code: "PR", name: "Puerto Rico" },
  { code: "QA", name: "Qatar" },
  { code: "RE", name: "Réunion" },
  { code: "RO", name: "Romania" },
  { code: "RU", name: "Russian Federation" },
  { code: "RW", name: "Rwanda" },
  { code: "BL", name: "Saint Barthélemy" },
  { code: "SH", name: "Saint Helena, Ascension and Tristan da Cunha" },
  { code: "KN", name: "Saint Kitts and Nevis" },
  { code: "LC", name: "Saint Lucia" },
  { code: "MF", name: "Saint Martin" },
  { code: "PM", name: "Saint Pierre and Miquelon" },
  { code: "VC", name: "Saint Vincent and the Grenadines" },
  { code: "WS", name: "Samoa" },
  { code: "SM", name: "San Marino" },
  { code: "ST", name: "Sao Tome and Principe" },
  { code: "SA", name: "Saudi Arabia" },
  { code: "SN", name: "Senegal" },
  { code: "RS", name: "Serbia" },
  { code: "SC", name: "Seychelles" },
  { code: "SL", name: "Sierra Leone" },
  { code: "SG", name: "Singapore" },
  { code: "SX", name: "Sint Maarten" },
  { code: "SK", name: "Slovakia" },
  { code: "SI", name: "Slovenia" },
  { code: "SB", name: "Solomon Islands" },
  { code: "SO", name: "Somalia" },
  { code: "ZA", name: "South Africa" },
  { code: "GS", name: "South Georgia and the South Sandwich Islands" },
  { code: "SS", name: "South Sudan" },
  { code: "ES", name: "Spain" },
  { code: "LK", name: "Sri Lanka" },
  { code: "SD", name: "Sudan" },
  { code: "SR", name: "Suriname" },
  { code: "SJ", name: "Svalbard and Jan Mayen" },
  { code: "SE", name: "Sweden" },
  { code: "CH", name: "Switzerland" },
  { code: "SY", name: "Syrian Arab Republic" },
  { code: "TW", name: "Taiwan" },
  { code: "TJ", name: "Tajikistan" },
  { code: "TZ", name: "Tanzania" },
  { code: "TH", name: "Thailand" },
  { code: "TL", name: "Timor-Leste" },
  { code: "TG", name: "Togo" },
  { code: "TK", name: "Tokelau" },
  { code: "TO", name: "Tonga" },
  { code: "TT", name: "Trinidad and Tobago" },
  { code: "TN", name: "Tunisia" },
  { code: "TR", name: "Turkey" },
  { code: "TM", name: "Turkmenistan" },
  { code: "TC", name: "Turks and Caicos Islands" },
  { code: "TV", name: "Tuvalu" },
  { code: "UG", name: "Uganda" },
  { code: "UA", name: "Ukraine" },
  { code: "AE", name: "United Arab Emirates" },
  { code: "GB", name: "United Kingdom" },
  { code: "UM", name: "United States Minor Outlying Islands" },
  { code: "US", name: "United States of America" },
  { code: "UY", name: "Uruguay" },
  { code: "UZ", name: "Uzbekistan" },
  { code: "VU", name: "Vanuatu" },
  { code: "VE", name: "Venezuela" },
  { code: "VN", name: "Vietnam" },
  { code: "VG", name: "Virgin Islands, British" },
  { code: "VI", name: "Virgin Islands, U.S." },
  { code: "WF", name: "Wallis and Futuna" },
  { code: "EH", name: "Western Sahara" },
  { code: "YE", name: "Yemen" },
  { code: "ZM", name: "Zambia" },
  { code: "ZW", name: "Zimbabwe" },
];

export const loader = async ({ request }) => {
  const { admin } = await authenticate.admin(request);

  // Fetch redirect rules metafield
  const response = await admin.graphql(
    `#graphql
      query getShopMetafields {
        shop {
          id
          redirectMetafield: metafield(namespace: "${METAFIELD_NAMESPACE}", key: "${METAFIELD_KEY}") {
            id
            value
          }
          marketsEnabledMetafield: metafield(namespace: "${METAFIELD_NAMESPACE}", key: "${MARKETS_METAFIELD_KEY}") {
            id
            value
          }
          autoRedirectMetafield: metafield(namespace: "${METAFIELD_NAMESPACE}", key: "${AUTO_REDIRECT_METAFIELD_KEY}") {
            id
            value
          }
        }
      }`,
  );

  const data = await response.json();
  const shop = data?.data?.shop;
  const redirectMetafield = shop?.redirectMetafield;
  const marketsEnabledMetafield = shop?.marketsEnabledMetafield;
  const autoRedirectMetafield = shop?.autoRedirectMetafield;

  // Parse boolean states
  const marketsEnabled = parseBooleanMetafield(marketsEnabledMetafield?.value);
  const autoRedirectEnabled = parseBooleanMetafield(autoRedirectMetafield?.value);

  return {
    shopId: shop?.id || null,
    metafieldId: redirectMetafield?.id || null,
    rules: parseMetafieldValue(redirectMetafield?.value),
    marketsEnabled,
    marketsMetafieldId: marketsEnabledMetafield?.id || null,
    autoRedirectMetafieldId: autoRedirectMetafield?.id || null,
    autoRedirectEnabled,
  };
};

export const action = async ({ request }) => {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();
  const actionType = formData.get("actionType");

  // Handle auto redirect toggle
  if (actionType === "toggleAutoRedirect") {
    const autoRedirectEnabled = formData.get("autoRedirectEnabled") === "true";

    const shopQuery = await admin.graphql(
      `#graphql
        query getShopId {
          shop {
            id
          }
        }`,
    );

    const shopData = await shopQuery.json();
    const shopId = shopData?.data?.shop?.id;

    if (!shopId) {
      return { success: false, error: "Could not retrieve shop ID" };
    }

    const mutation = `#graphql
      mutation SetAutoRedirectEnabled($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          metafields {
            id
            namespace
            key
            value
          }
          userErrors {
            field
            message
          }
        }
      }`;

    const response = await admin.graphql(mutation, {
      variables: {
        metafields: [
          {
            namespace: METAFIELD_NAMESPACE,
            key: AUTO_REDIRECT_METAFIELD_KEY,
            type: "single_line_text_field",
            value: autoRedirectEnabled.toString(),
            ownerId: shopId,
          },
        ],
      },
    });

    const result = await response.json();

    if (result?.data?.metafieldsSet?.userErrors?.length > 0) {
      return {
        success: false,
        error: result.data.metafieldsSet.userErrors[0].message,
      };
    }

    return { success: true, autoRedirectToggled: true };
  }

  // Handle markets toggle
  if (actionType === "toggleMarkets") {
    const marketsEnabled = formData.get("marketsEnabled") === "true";

    // First, get the shop ID
    const shopQuery = await admin.graphql(
      `#graphql
        query getShopId {
          shop {
            id
          }
        }`,
    );

    const shopData = await shopQuery.json();
    const shopId = shopData?.data?.shop?.id;

    if (!shopId) {
      return { success: false, error: "Could not retrieve shop ID" };
    }

    const mutation = `#graphql
      mutation SetMarketsEnabled($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          metafields {
            id
            namespace
            key
            value
          }
          userErrors {
            field
            message
          }
        }
      }`;

    const response = await admin.graphql(mutation, {
      variables: {
        metafields: [
          {
            namespace: METAFIELD_NAMESPACE,
            key: MARKETS_METAFIELD_KEY,
            type: "single_line_text_field",
            value: marketsEnabled.toString(),
            ownerId: shopId,
          },
        ],
      },
    });

    const result = await response.json();

    if (result?.data?.metafieldsSet?.userErrors?.length > 0) {
      return {
        success: false,
        error: result.data.metafieldsSet.userErrors[0].message,
      };
    }

    return { success: true, marketsToggled: true };
  }

  // Handle redirect rules save
  const rulesJson = formData.get("rules");

  let rules = [];
  try {
    rules = JSON.parse(rulesJson);
  } catch (error) {
    return { success: false, error: "Invalid rules format" };
  }

  const sanitizedRules = sanitizeRules(rules);

  const existingMetafieldId = formData.get("metafieldId");
  const ownerId = formData.get("shopId");

  const mutation = `#graphql
    mutation CreateShopMetafield($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields {
          id
          namespace
          key
          value
        }
        userErrors {
          field
          message
        }
      }
    }`;

  let resolvedOwnerId =
    typeof ownerId === "string" && ownerId.length > 0 ? ownerId : null;

  if (!resolvedOwnerId) {
    const shopQuery = await admin.graphql(
      `#graphql
        query getShopId {
          shop {
            id
          }
        }`,
    );

    const shopData = await shopQuery.json();
    const shopId = shopData?.data?.shop?.id;

    if (!shopId) {
      return { success: false, error: "Could not retrieve shop ID" };
    }

    resolvedOwnerId = shopId;
  }

  const resolvedMetafieldId =
    typeof existingMetafieldId === "string" && existingMetafieldId.length > 0
      ? existingMetafieldId
      : null;

  const metafieldInput = {
    namespace: METAFIELD_NAMESPACE,
    key: METAFIELD_KEY,
    type: "json",
    value: JSON.stringify(sanitizedRules),
    ownerId: resolvedOwnerId,
  };

  if (resolvedMetafieldId) {
    metafieldInput.id = resolvedMetafieldId;
  }

  const response = await admin.graphql(mutation, {
    variables: {
      metafields: [metafieldInput],
    },
  });

  const result = await response.json();

  if (result?.data?.metafieldsSet?.userErrors?.length > 0) {
    return {
      success: false,
      error: result.data.metafieldsSet.userErrors[0].message,
    };
  }

  return {
    success: true,
    metafieldId: result?.data?.metafieldsSet?.metafields?.[0]?.id || resolvedMetafieldId,
    shopId: resolvedOwnerId,
  };
};

export default function Index() {
  const loaderData = useLoaderData();
  const fetcher = useFetcher();
  const shopify = useAppBridge();

  const lastActionTypeRef = useRef(null);

  const [rules, setRules] = useState(() => {
    return loaderData.rules.length > 0 ? loaderData.rules : [];
  });

  const [marketsEnabled, setMarketsEnabled] = useState(loaderData.marketsEnabled || false);
  const [autoRedirectEnabled, setAutoRedirectEnabled] = useState(loaderData.autoRedirectEnabled || false);

  const [isSaving, setIsSaving] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState(null);
  const [modalForm, setModalForm] = useState({
    countries: [],
    url: "",
  });

  useEffect(() => {
    if (fetcher.state === "submitting") {
      setIsSaving(true);
    } else if (fetcher.state === "idle" && isSaving) {
      setIsSaving(false);
      const lastActionType = lastActionTypeRef.current;

      if (fetcher.data?.success) {
        if (fetcher.data?.autoRedirectToggled) {
          shopify.toast.show(
            `Auto redirect ${autoRedirectEnabled ? "enabled" : "disabled"}`,
          );
        } else if (fetcher.data?.marketsToggled) {
          shopify.toast.show("Shopify Markets integration updated");
          // Reload to fetch markets data
          window.location.reload();
        } else {
          shopify.toast.show("Rule saved successfully");
        }
      } else if (fetcher.data?.error) {
        if (lastActionType === "toggleAutoRedirect") {
          setAutoRedirectEnabled((previous) => !previous);
        }

        if (lastActionType === "toggleMarkets") {
          setMarketsEnabled((previous) => !previous);
        }

        shopify.toast.show(`Error: ${fetcher.data.error}`, { isError: true });
      }

      lastActionTypeRef.current = null;
    }
  }, [fetcher.state, fetcher.data, isSaving, shopify, autoRedirectEnabled]);

  // Update markets data when loader data changes
  useEffect(() => {
    setAutoRedirectEnabled(loaderData.autoRedirectEnabled || false);
    setMarketsEnabled(loaderData.marketsEnabled || false);
  }, [loaderData]);

  const handleOpenModal = (index = null) => {
    if (index !== null) {
      setEditingIndex(index);
      setModalForm(rules[index]);
    } else {
      setEditingIndex(null);
      setModalForm(createEmptyRule());
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingIndex(null);
    setModalForm(createEmptyRule());
  };

  const handleAddCountry = (countryCode) => {
    if (!modalForm.countries.includes(countryCode)) {
      setModalForm({
        ...modalForm,
        countries: [...modalForm.countries, countryCode],
      });
    }
  };

  const handleRemoveCountry = (countryCode) => {
    setModalForm({
      ...modalForm,
      countries: modalForm.countries.filter((code) => code !== countryCode),
    });
  };

  const handleModalUrlChange = (url) => {
    setModalForm({
      ...modalForm,
      url,
    });
  };

  const saveRulesToServer = (rulesToSave) => {
    const formData = new FormData();
    formData.append("rules", JSON.stringify(rulesToSave));
    if (loaderData.metafieldId) {
      formData.append("metafieldId", loaderData.metafieldId);
    }
    if (loaderData.shopId) {
      formData.append("shopId", loaderData.shopId);
    }
    fetcher.submit(formData, { method: "post" });
  };

  const handleSaveRule = () => {
    if (modalForm.countries.length === 0 || !modalForm.url.trim()) {
      shopify.toast.show("Please select at least one country and enter a URL", {
        isError: true,
      });
      return;
    }

    const newRules = [...rules];
    if (editingIndex !== null) {
      newRules[editingIndex] = modalForm;
    } else {
      newRules.push(modalForm);
    }
    setRules(newRules);
    handleCloseModal();
    
    // Automatically save to server
    saveRulesToServer(newRules);
  };

  const handleRemoveRule = (index) => {
    const newRules = rules.filter((_, i) => i !== index);
    setRules(newRules);
    
    // Automatically save to server
    saveRulesToServer(newRules);
  };

  const handleToggleEnabled = (index) => {
    const newRules = [...rules];
    newRules[index] = {
      ...newRules[index],
      enabled: !newRules[index].enabled,
    };
    setRules(newRules);
    
    // Automatically save to server
    saveRulesToServer(newRules);
  };

  const handleTogglePreserveRelative = (index) => {
    const newRules = [...rules];
    newRules[index] = {
      ...newRules[index],
      preserveRelative: !newRules[index].preserveRelative,
    };
    setRules(newRules);
    
    // Automatically save to server
    saveRulesToServer(newRules);
  };

  const handleToggleMarkets = () => {
    const newMarketsEnabled = !marketsEnabled;
    setMarketsEnabled(newMarketsEnabled);

    const formData = new FormData();
    formData.append("actionType", "toggleMarkets");
    formData.append("marketsEnabled", newMarketsEnabled.toString());
    lastActionTypeRef.current = "toggleMarkets";
    fetcher.submit(formData, { method: "post" });
  };

  const handleToggleAutoRedirect = () => {
    const newAutoRedirectEnabled = !autoRedirectEnabled;
    setAutoRedirectEnabled(newAutoRedirectEnabled);

    const formData = new FormData();
    formData.append("actionType", "toggleAutoRedirect");
    formData.append("autoRedirectEnabled", newAutoRedirectEnabled.toString());
    lastActionTypeRef.current = "toggleAutoRedirect";
    fetcher.submit(formData, { method: "post" });
  };

  const selectedCountryCodes = useMemo(() => {
    const allSelected = new Set();
    rules.forEach((rule, index) => {
      if (index !== editingIndex) {
        rule.countries.forEach((code) => allSelected.add(code));
      }
    });
    return allSelected;
  }, [rules, editingIndex]);

  return (
    <div style={{ padding: "32px", maxWidth: "1280px", margin: "0 auto", backgroundColor: "#f8f9fa", minHeight: "100vh" }}>
      {/* Auto Redirect Section */}
      <div style={{
        marginBottom: "28px",
        backgroundColor: "#ffffff",
        borderRadius: "16px",
        border: "1px solid #e8eaed",
        boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.06)",
        padding: "24px 28px",
      }}>
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "16px",
        }}>
          <div style={{ flex: 1 }}>
            <h2 style={{ fontSize: "16px", fontWeight: 600, marginBottom: "6px", color: "#202124", letterSpacing: "-0.3px" }}>
              ⚡ Auto redirect visitors
            </h2>
            <p style={{ color: "#5f6368", fontSize: "12px", margin: 0, lineHeight: "1.5" }}>
              Skip the popup and automatically send visitors to a matching rule when one exists.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <span style={{ fontSize: "12px", color: "#5f6368", fontWeight: 500 }}>
              {autoRedirectEnabled ? "Enabled" : "Disabled"}
            </span>
            <ToggleSwitch
              checked={autoRedirectEnabled}
              onChange={handleToggleAutoRedirect}
              disabled={fetcher.state === "submitting" && lastActionTypeRef.current === "toggleAutoRedirect"}
            />
          </div>
        </div>
      </div>

      {/* Shopify Markets Integration Section */}
      <div style={{
        marginBottom: "28px",
        backgroundColor: "#ffffff",
        borderRadius: "16px",
        border: "1px solid #e8eaed",
        boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.06)",
        padding: "24px 28px",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <div style={{ flex: 1 }}>
            <h2 style={{ fontSize: "16px", fontWeight: 600, marginBottom: "6px", color: "#202124", letterSpacing: "-0.3px" }}>
              🌍 Shopify Markets Integration
            </h2>
            <p style={{ color: "#5f6368", fontSize: "12px", margin: 0, lineHeight: "1.5" }}>
              Display your Shopify Markets configuration alongside manual redirect rules
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <span style={{ fontSize: "12px", color: "#5f6368", fontWeight: 500 }}>
              {marketsEnabled ? "Enabled" : "Disabled"}
            </span>
            <ToggleSwitch
              checked={marketsEnabled}
              onChange={handleToggleMarkets}
              disabled={fetcher.state === "submitting" && lastActionTypeRef.current === "toggleMarkets"}
            />
          </div>
        </div>


      </div>

      {/* Country Redirect Rules Section Header */}
      <div style={{ 
        backgroundColor: "#ffffff",
        borderRadius: "12px",
        padding: "24px",
        marginBottom: "20px",
        boxShadow: "0 1px 3px rgba(0, 0, 0, 0.1)",
        border: "1px solid #e8eaed",
        display: "flex", 
        justifyContent: "space-between", 
        alignItems: "center",
        gap: "20px"
      }}>
        <div style={{ flex: 1 }}>
          <h1 style={{ fontSize: "22px", fontWeight: 600, marginBottom: "6px", color: "#202124", letterSpacing: "-0.5px" }}>
            Country Redirect Rules
            {isSaving && (
              <span style={{ marginLeft: "12px", fontSize: "13px", color: "#5f6368", fontWeight: 400 }}>
                (Saving...)
              </span>
            )}
          </h1>
          <p style={{ color: "#5f6368", fontSize: "13px", lineHeight: "1.6", margin: 0 }}>
            Configure redirect rules based on visitor country. When a visitor from
            a selected country visits your store, they will be redirected to the
            specified URL.
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleOpenModal()}
          onMouseEnter={(e) => {
            e.target.style.backgroundColor = "#1557b0";
            e.target.style.boxShadow = "0 2px 8px rgba(26, 115, 232, 0.3)";
          }}
          onMouseLeave={(e) => {
            e.target.style.backgroundColor = "#1a73e8";
            e.target.style.boxShadow = "0 1px 3px rgba(26, 115, 232, 0.2)";
          }}
          style={{
            padding: "12px 24px",
            borderRadius: "10px",
            border: "none",
            backgroundColor: "#1a73e8",
            color: "#ffffff",
            cursor: "pointer",
            fontSize: "13px",
            fontWeight: 500,
            whiteSpace: "nowrap",
            transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
            boxShadow: "0 1px 3px rgba(26, 115, 232, 0.2)",
          }}
        >
          + Add Rule
        </button>
      </div>

      <div style={tableStyles.container}>
        <table style={tableStyles.table}>
          <thead>
            <tr>
              <th style={{ ...tableStyles.headerCell, width: "5%" }}>
                #
              </th>
              <th style={{ ...tableStyles.headerCell, width: "25%" }}>
                Countries
              </th>
              <th style={{ ...tableStyles.headerCell, width: "25%" }}>
                Redirect URL
              </th>
              <th style={{ ...tableStyles.headerCell, width: "10%", textAlign: "center" }}>
                Enabled
              </th>
              <th style={{ ...tableStyles.headerCell, width: "12%", textAlign: "center" }}>
                Preserve Path
              </th>
              <th style={{ ...tableStyles.headerCell, width: "13%", textAlign: "center" }}>
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {rules.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ ...tableStyles.cell, textAlign: "center", padding: "80px 40px", borderBottom: "none" }}>
                  <div style={tableStyles.emptyState}>
                    <div style={{ fontSize: "56px", marginBottom: "20px", opacity: 0.8 }}>📋</div>
                    <div style={{ marginBottom: "10px", fontSize: "16px", fontWeight: 600, color: "#202124", letterSpacing: "-0.3px" }}>
                      No redirect rules yet
                    </div>
                    <div style={{ color: "#5f6368", fontSize: "13px", lineHeight: "1.6" }}>
                      Click the "Add Rule" button to create your first country redirect rule.
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              rules.map((rule, index) => (
                <TableRow
                  key={index}
                  rule={rule}
                  index={index}
                  onEdit={handleOpenModal}
                  onDelete={handleRemoveRule}
                  onToggleEnabled={handleToggleEnabled}
                  onTogglePreserveRelative={handleTogglePreserveRelative}
                  countryOptions={countryOptions}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* App Embed Card */}
      <div style={{
        marginTop: "32px",
        backgroundColor: "#ffffff",
        borderRadius: "16px",
        border: "1px solid #e8eaed",
        boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.06)",
        padding: "28px 32px",
      }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: "20px" }}>
          <div style={{
            fontSize: "36px",
            flexShrink: 0,
          }}>
            🔌
          </div>
          <div style={{ flex: 1 }}>
            <h2 style={{ 
              fontSize: "17px", 
              fontWeight: 600, 
              marginBottom: "10px",
              color: "#202124",
              letterSpacing: "-0.3px",
            }}>
              App Embed Setup
            </h2>
            <p style={{ 
              color: "#5f6368", 
              fontSize: "13px", 
              lineHeight: "1.6",
              marginBottom: "20px",
            }}>
              To activate the country redirect functionality on your store, you need to enable the app embed in your theme settings.
            </p>
            
            <div style={{
              backgroundColor: "#fafbfc",
              border: "1px solid #e8eaed",
              borderRadius: "12px",
              padding: "20px 24px",
              marginBottom: "20px",
            }}>
              <h3 style={{
                fontSize: "14px",
                fontWeight: 600,
                marginBottom: "14px",
                color: "#202124",
              }}>
                📋 Setup Instructions:
              </h3>
              <ol style={{
                margin: 0,
                paddingLeft: "20px",
                color: "#3c4043",
                fontSize: "13px",
                lineHeight: "2",
              }}>
                <li>Go to your Shopify admin</li>
                <li>Navigate to <strong>Online Store → Themes</strong></li>
                <li>Click <strong>Customize</strong> on your active theme</li>
                <li>In the theme editor, click the <strong>App embeds</strong> icon (puzzle piece) in the left sidebar</li>
                <li>Find <strong>"Country Redirect"</strong> in the list</li>
                <li>Toggle it <strong>ON</strong> to enable</li>
                <li>Click <strong>Save</strong> in the top right corner</li>
              </ol>
            </div>

            <div style={{
              display: "flex",
              alignItems: "center",
              gap: "14px",
              padding: "14px 18px",
              backgroundColor: "#fef7e0",
              border: "1px solid #f9e6a0",
              borderRadius: "10px",
            }}>
              <span style={{ fontSize: "22px" }}>⚠️</span>
              <p style={{
                margin: 0,
                fontSize: "13px",
                color: "#7c5800",
                lineHeight: "1.5",
              }}>
                <strong>Important:</strong> The redirect rules will only work after you enable the app embed in your theme settings.
              </p>
            </div>

            <div style={{ marginTop: "16px" }}>
              <a
                href="https://admin.shopify.com/store/settings/apps"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "10px 20px",
                  borderRadius: "8px",
                  border: "1px solid #c9cccf",
                  backgroundColor: "#ffffff",
                  color: "#202223",
                  textDecoration: "none",
                  fontSize: "14px",
                  fontWeight: 500,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
                onMouseEnter={(e) => {
                  e.target.style.backgroundColor = "#f3f4f6";
                  e.target.style.borderColor = "#9ca3af";
                }}
                onMouseLeave={(e) => {
                  e.target.style.backgroundColor = "#ffffff";
                  e.target.style.borderColor = "#c9cccf";
                }}
              >
                <span>Open Theme Editor</span>
                <span>→</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0, 0, 0, 0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            backdropFilter: "blur(2px)",
          }}
          onClick={handleCloseModal}
        >
          <div
            style={{
              backgroundColor: "#ffffff",
              borderRadius: "16px",
              padding: "32px",
              maxWidth: "640px",
              width: "90%",
              maxHeight: "85vh",
              overflow: "auto",
              boxShadow: "0 8px 32px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.08)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ fontSize: "20px", fontWeight: 600, marginBottom: "24px", color: "#202124", letterSpacing: "-0.5px" }}>
              {editingIndex !== null ? "Edit Redirect Rule" : "Add New Redirect Rule"}
            </h2>

            <div style={{ marginBottom: "24px" }}>
              <label style={{ display: "block", fontWeight: 600, marginBottom: "10px", fontSize: "13px", color: "#3c4043" }}>
                Select Countries
              </label>
              <select
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: "10px",
                  border: "1px solid #dadce0",
                  fontSize: "14px",
                  marginBottom: "14px",
                  color: "#3c4043",
                  backgroundColor: "#ffffff",
                  transition: "border-color 0.2s ease",
                }}
                onChange={(e) => {
                  if (e.target.value) {
                    handleAddCountry(e.target.value);
                    e.target.value = "";
                  }
                }}
                onFocus={(e) => e.target.style.borderColor = "#1a73e8"}
                onBlur={(e) => e.target.style.borderColor = "#dadce0"}
                defaultValue=""
              >
                <option value="">-- Select a country to add --</option>
                {countryOptions.map((country) => {
                  const isAlreadySelected = modalForm.countries.includes(country.code);
                  const isUsedElsewhere = selectedCountryCodes.has(country.code);
                  const isDisabled = isAlreadySelected || isUsedElsewhere;
                  
                  return (
                    <option
                      key={country.code}
                      value={country.code}
                      disabled={isDisabled}
                    >
                      {country.name} ({country.code})
                      {isAlreadySelected ? " - Selected" : ""}
                      {isUsedElsewhere && !isAlreadySelected ? " - Used in another rule" : ""}
                    </option>
                  );
                })}
              </select>

              {modalForm.countries.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                  {modalForm.countries.map((code) => {
                    const country = countryOptions.find((c) => c.code === code);
                    return (
                      <div
                        key={code}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          padding: "8px 14px",
                          backgroundColor: "#e8f0fe",
                          border: "1px solid #d2e3fc",
                          borderRadius: "8px",
                          fontSize: "13px",
                          color: "#1967d2",
                          fontWeight: 500,
                        }}
                      >
                        <span>{country?.name || code}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveCountry(code)}
                          style={{
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            color: "#ea4335",
                            fontSize: "18px",
                            padding: "0",
                            lineHeight: "1",
                            fontWeight: "bold",
                          }}
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div style={{ marginBottom: "28px" }}>
              <label style={{ display: "block", fontWeight: 600, marginBottom: "10px", fontSize: "13px", color: "#3c4043" }}>
                Redirect URL
              </label>
              <input
                type="url"
                value={modalForm.url}
                onChange={(e) => handleModalUrlChange(e.target.value)}
                placeholder="https://example.com"
                onFocus={(e) => {
                  e.target.style.borderColor = "#1a73e8";
                  e.target.style.boxShadow = "0 0 0 3px rgba(26, 115, 232, 0.1)";
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = "#dadce0";
                  e.target.style.boxShadow = "none";
                }}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: "10px",
                  border: "1px solid #dadce0",
                  fontSize: "14px",
                  color: "#3c4043",
                  transition: "border-color 0.2s ease, box-shadow 0.2s ease",
                }}
              />
              <div style={{ marginTop: "8px", fontSize: "12px", color: "#5f6368", lineHeight: "1.5" }}>
                Enter the full URL including https://
              </div>
            </div>

            <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={handleCloseModal}
                onMouseEnter={(e) => {
                  e.target.style.backgroundColor = "#f8f9fa";
                  e.target.style.borderColor = "#dadce0";
                }}
                onMouseLeave={(e) => {
                  e.target.style.backgroundColor = "#ffffff";
                  e.target.style.borderColor = "#dadce0";
                }}
                style={{
                  padding: "10px 24px",
                  borderRadius: "10px",
                  border: "1px solid #dadce0",
                  backgroundColor: "#ffffff",
                  color: "#3c4043",
                  cursor: "pointer",
                  fontSize: "13px",
                  fontWeight: 500,
                  transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveRule}
                onMouseEnter={(e) => {
                  e.target.style.backgroundColor = "#1557b0";
                  e.target.style.boxShadow = "0 2px 8px rgba(26, 115, 232, 0.3)";
                }}
                onMouseLeave={(e) => {
                  e.target.style.backgroundColor = "#1a73e8";
                  e.target.style.boxShadow = "0 1px 3px rgba(26, 115, 232, 0.2)";
                }}
                style={{
                  padding: "10px 24px",
                  borderRadius: "10px",
                  border: "none",
                  backgroundColor: "#1a73e8",
                  color: "#ffffff",
                  cursor: "pointer",
                  fontSize: "13px",
                  fontWeight: 500,
                  transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                  boxShadow: "0 1px 3px rgba(26, 115, 232, 0.2)",
                }}
              >
                {editingIndex !== null ? "Update Rule" : "Add Rule"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};