import { useEffect, useMemo, useState } from "react";
import { useFetcher, useLoaderData, useRouteError } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";

const METAFIELD_NAMESPACE = "country_blocker";
const METAFIELD_KEY = "blocked_countries";

const createEmptyBlockRule = () => ({
  countries: [],
  message: "",
  enabled: true,
});

const sanitizeBlockRules = (rules) => {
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
      const message = typeof rule?.message === "string" ? rule.message.trim() : "";
      const enabled = typeof rule?.enabled === "boolean" ? rule.enabled : true;

      if (countries.length === 0 || message.length === 0) {
        return null;
      }

      return {
        countries: [...new Set(countries)],
        message,
        enabled,
      };
    })
    .filter(Boolean);
};

const parseMetafieldValue = (value) => {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value);
    return sanitizeBlockRules(parsed);
  } catch (error) {
    return [];
  }
};

const tableStyles = {
  container: {
    width: "100%",
    overflowX: "auto",
    backgroundColor: "#ffffff",
    borderRadius: "12px",
    border: "1px solid #e1e3e5",
    boxShadow: "0 1px 3px rgba(0, 0, 0, 0.05)",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
  },
  headerCell: {
    textAlign: "left",
    borderBottom: "2px solid #e1e3e5",
    padding: "16px",
    fontWeight: 600,
    fontSize: "13px",
    color: "#202223",
    backgroundColor: "#f9fafb",
    textTransform: "uppercase",
    letterSpacing: "0.5px",
  },
  cell: {
    borderBottom: "1px solid #e1e3e5",
    padding: "16px",
    verticalAlign: "middle",
    fontSize: "14px",
    color: "#202223",
  },
  select: {
    width: "100%",
    padding: "10px 12px",
    borderRadius: "8px",
    border: "1px solid #c9cccf",
    fontSize: "14px",
    backgroundColor: "#ffffff",
    cursor: "pointer",
  },
  input: {
    width: "100%",
    padding: "10px 12px",
    borderRadius: "8px",
    border: "1px solid #c9cccf",
    fontSize: "14px",
    backgroundColor: "#ffffff",
  },
  textarea: {
    width: "100%",
    padding: "10px 12px",
    borderRadius: "8px",
    border: "1px solid #c9cccf",
    fontSize: "14px",
    backgroundColor: "#ffffff",
    minHeight: "80px",
    fontFamily: "inherit",
    resize: "vertical",
  },
  button: {
    padding: "10px 20px",
    borderRadius: "8px",
    border: "none",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: 500,
    transition: "all 0.2s ease",
  },
  editButton: {
    backgroundColor: "#f1f2f3",
    color: "#202223",
    marginRight: "8px",
  },
  deleteButton: {
    backgroundColor: "#ffffff",
    color: "#d72c0d",
    border: "1px solid #d72c0d",
  },
  countryTag: {
    display: "inline-block",
    padding: "4px 10px",
    margin: "2px",
    borderRadius: "6px",
    fontSize: "13px",
    fontWeight: 500,
    backgroundColor: "#ffe5e5",
    color: "#d72c0d",
    border: "1px solid #ffb3b3",
  },
  emptyState: {
    textAlign: "center",
    padding: "60px 20px",
  },
  emptyIcon: {
    fontSize: "48px",
    marginBottom: "16px",
  },
  emptyHeading: {
    fontSize: "18px",
    fontWeight: 600,
    color: "#202223",
    marginBottom: "8px",
  },
  emptyText: {
    fontSize: "14px",
    color: "#6d7175",
  },
  modal: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
  },
  modalContent: {
    backgroundColor: "#ffffff",
    borderRadius: "12px",
    padding: "24px",
    maxWidth: "600px",
    width: "90%",
    maxHeight: "90vh",
    overflowY: "auto",
    boxShadow: "0 4px 12px rgba(0, 0, 0, 0.15)",
  },
  modalHeader: {
    fontSize: "20px",
    fontWeight: 600,
    marginBottom: "20px",
    color: "#202223",
  },
  selectedCountriesContainer: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    padding: "12px",
    backgroundColor: "#f9fafb",
    borderRadius: "8px",
    minHeight: "50px",
    border: "1px solid #e1e3e5",
  },
  selectedCountryTag: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    padding: "6px 10px",
    borderRadius: "6px",
    fontSize: "13px",
    fontWeight: 500,
    backgroundColor: "#ffe5e5",
    color: "#d72c0d",
    border: "1px solid #ffb3b3",
  },
  removeButton: {
    background: "none",
    border: "none",
    color: "#d72c0d",
    cursor: "pointer",
    fontSize: "16px",
    padding: "0",
    lineHeight: "1",
    fontWeight: "bold",
  },
};

const ToggleSwitch = ({ checked, onChange, disabled = false }) => {
  const switchStyle = {
    position: "relative",
    display: "inline-block",
    width: "44px",
    height: "24px",
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.5 : 1,
  };

  const sliderStyle = {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: checked ? "#008060" : "#c9cccf",
    borderRadius: "24px",
    transition: "background-color 0.2s ease",
  };

  const circleStyle = {
    position: "absolute",
    top: "2px",
    left: checked ? "22px" : "2px",
    width: "20px",
    height: "20px",
    backgroundColor: "#ffffff",
    borderRadius: "50%",
    transition: "left 0.2s ease",
  };

  return (
    <div style={switchStyle} onClick={disabled ? undefined : onChange}>
      <div style={sliderStyle}>
        <div style={circleStyle}></div>
      </div>
    </div>
  );
};

const TableRow = ({ rule, index, onEdit, onDelete, onToggleEnabled, countryNames }) => {
  const [isHovered, setIsHovered] = useState(false);

  const rowStyle = {
    backgroundColor: isHovered ? "#f9fafb" : "#ffffff",
    transition: "background-color 0.15s ease",
  };

  return (
    <tr
      style={rowStyle}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <td style={{ ...tableStyles.cell, width: "5%" }}>{index + 1}</td>
      <td style={{ ...tableStyles.cell, width: "30%" }}>
        {rule.countries.map((code) => (
          <span key={code} style={tableStyles.countryTag}>
            {countryNames[code] || code} ({code})
          </span>
        ))}
      </td>
      <td style={{ ...tableStyles.cell, width: "35%" }}>{rule.message}</td>
      <td style={{ ...tableStyles.cell, width: "15%", textAlign: "center" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
          <ToggleSwitch
            checked={rule.enabled}
            onChange={() => onToggleEnabled(index)}
          />
          <span style={{ fontSize: "12px", color: "#6d7175" }}>
            {rule.enabled ? "Active" : "Inactive"}
          </span>
        </div>
      </td>
      <td style={{ ...tableStyles.cell, width: "15%" }}>
        <button
          onClick={() => onEdit(index)}
          style={{
            ...tableStyles.button,
            ...tableStyles.editButton,
          }}
          onMouseEnter={(e) => {
            e.target.style.backgroundColor = "#e3e4e5";
          }}
          onMouseLeave={(e) => {
            e.target.style.backgroundColor = "#f1f2f3";
          }}
        >
          Edit
        </button>
        <button
          onClick={() => onDelete(index)}
          style={{
            ...tableStyles.button,
            ...tableStyles.deleteButton,
          }}
          onMouseEnter={(e) => {
            e.target.style.backgroundColor = "#d72c0d";
            e.target.style.color = "#ffffff";
          }}
          onMouseLeave={(e) => {
            e.target.style.backgroundColor = "#ffffff";
            e.target.style.color = "#d72c0d";
          }}
        >
          Delete
        </button>
      </td>
    </tr>
  );
};

const AddBlockRuleModal = ({ isOpen, onClose, onSave, editingRule, availableCountries }) => {
  const [selectedCountries, setSelectedCountries] = useState([]);
  const [blockMessage, setBlockMessage] = useState("");

  useEffect(() => {
    if (editingRule) {
      setSelectedCountries(editingRule.countries || []);
      setBlockMessage(editingRule.message || "");
    } else {
      setSelectedCountries([]);
      setBlockMessage("");
    }
  }, [editingRule, isOpen]);

  const handleCountrySelect = (e) => {
    const countryCode = e.target.value;
    if (countryCode && !selectedCountries.includes(countryCode)) {
      setSelectedCountries([...selectedCountries, countryCode]);
    }
    // Reset the select to show placeholder
    e.target.value = "";
  };

  const handleRemoveCountry = (country) => {
    setSelectedCountries(selectedCountries.filter((c) => c !== country));
  };

  const handleSave = () => {
    if (selectedCountries.length === 0 || !blockMessage.trim()) {
      return;
    }
    onSave({
      countries: selectedCountries,
      message: blockMessage.trim(),
      enabled: editingRule?.enabled ?? true,
    });
  };

  if (!isOpen) return null;

  const unselectedCountries = Object.keys(availableCountries)
    .filter((code) => !selectedCountries.includes(code))
    .sort((a, b) => availableCountries[a].localeCompare(availableCountries[b]));

  return (
    <div style={tableStyles.modal} onClick={onClose}>
      <div style={tableStyles.modalContent} onClick={(e) => e.stopPropagation()}>
        <h2 style={tableStyles.modalHeader}>
          {editingRule ? "Edit Block Rule" : "Add New Block Rule"}
        </h2>

        <div style={{ marginBottom: "20px" }}>
          <label
            style={{
              display: "block",
              marginBottom: "8px",
              fontWeight: 500,
              fontSize: "14px",
            }}
          >
            Select Countries to Block
          </label>
          <select
            onChange={handleCountrySelect}
            style={{ ...tableStyles.select, marginBottom: "12px" }}
            defaultValue=""
          >
            <option value="">-- Select a country --</option>
            {unselectedCountries.map((code) => (
              <option key={code} value={code}>
                {availableCountries[code]} ({code})
              </option>
            ))}
          </select>

          <div style={tableStyles.selectedCountriesContainer}>
            {selectedCountries.length === 0 ? (
              <span style={{ color: "#6d7175", fontSize: "13px" }}>
                No countries selected
              </span>
            ) : (
              selectedCountries.map((code) => (
                <span key={code} style={tableStyles.selectedCountryTag}>
                  {availableCountries[code]} ({code})
                  <button
                    onClick={() => handleRemoveCountry(code)}
                    style={tableStyles.removeButton}
                    title="Remove"
                  >
                    ×
                  </button>
                </span>
              ))
            )}
          </div>
        </div>

        <div style={{ marginBottom: "24px" }}>
          <label
            style={{
              display: "block",
              marginBottom: "8px",
              fontWeight: 500,
              fontSize: "14px",
            }}
          >
            Block Message
          </label>
          <textarea
            value={blockMessage}
            onChange={(e) => setBlockMessage(e.target.value)}
            placeholder="Enter the message to display to blocked visitors..."
            style={tableStyles.textarea}
          />
          <div style={{ marginTop: "8px", fontSize: "13px", color: "#6d7175" }}>
            This message will be displayed to visitors from blocked countries
          </div>
        </div>

        <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
          <button
            onClick={onClose}
            style={{
              ...tableStyles.button,
              backgroundColor: "#f1f2f3",
              color: "#202223",
            }}
            onMouseEnter={(e) => {
              e.target.style.backgroundColor = "#e3e4e5";
            }}
            onMouseLeave={(e) => {
              e.target.style.backgroundColor = "#f1f2f3";
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={selectedCountries.length === 0 || !blockMessage.trim()}
            style={{
              ...tableStyles.button,
              backgroundColor:
                selectedCountries.length === 0 || !blockMessage.trim()
                  ? "#c9cccf"
                  : "#008060",
              color: "#ffffff",
              cursor:
                selectedCountries.length === 0 || !blockMessage.trim()
                  ? "not-allowed"
                  : "pointer",
            }}
            onMouseEnter={(e) => {
              if (selectedCountries.length > 0 && blockMessage.trim()) {
                e.target.style.backgroundColor = "#006e52";
              }
            }}
            onMouseLeave={(e) => {
              if (selectedCountries.length > 0 && blockMessage.trim()) {
                e.target.style.backgroundColor = "#008060";
              }
            }}
          >
            {editingRule ? "Update Rule" : "Add Rule"}
          </button>
        </div>
      </div>
    </div>
  );
};

export const loader = async ({ request }) => {
  const { admin } = await authenticate.admin(request);

  const response = await admin.graphql(
    `#graphql
      query getShopMetafield {
        shop {
          id
          metafield(namespace: "${METAFIELD_NAMESPACE}", key: "${METAFIELD_KEY}") {
            id
            value
          }
        }
      }`,
  );

  const responseJson = await response.json();
  const shop = responseJson?.data?.shop;
  const metafield = shop?.metafield;

  return {
    shopId: shop?.id || null,
    metafieldId: metafield?.id || null,
    rules: parseMetafieldValue(metafield?.value),
  };
};

export const action = async ({ request }) => {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();
  const rulesJson = formData.get("rules");
  const metafieldId = formData.get("metafieldId");
  const shopId = formData.get("shopId");

  let rules = [];
  try {
    rules = JSON.parse(rulesJson);
  } catch (error) {
    return { ok: false, error: "Invalid rules format" };
  }

  const sanitizedRules = sanitizeBlockRules(rules);

  const mutation = `#graphql
    mutation updateShopMetafield($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields {
          id
          value
        }
        userErrors {
          field
          message
        }
      }
    }`;

  const metafieldInput = {
    namespace: METAFIELD_NAMESPACE,
    key: METAFIELD_KEY,
    type: "json",
    value: JSON.stringify(sanitizedRules),
  };

  // Add id if updating existing metafield, otherwise add ownerId for new metafield
  if (metafieldId) {
    metafieldInput.id = metafieldId;
  } else if (shopId) {
    metafieldInput.ownerId = shopId;
  }

  const variables = {
    metafields: [metafieldInput],
  };

  const response = await admin.graphql(mutation, { variables });
  const responseJson = await response.json();

  if (responseJson?.data?.metafieldsSet?.userErrors?.length > 0) {
    return {
      ok: false,
      error: responseJson.data.metafieldsSet.userErrors[0].message,
    };
  }

  return {
    ok: true,
    metafieldId:
      responseJson?.data?.metafieldsSet?.metafields?.[0]?.id || metafieldId,
  };
};

export default function CountryBlocker() {
  const loaderData = useLoaderData();
  const fetcher = useFetcher();
  const shopify = useAppBridge();

  const [rules, setRules] = useState([]);
  const [metafieldId, setMetafieldId] = useState(null);
  const [shopId, setShopId] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState(null);
  const [editingRule, setEditingRule] = useState(null);

  useEffect(() => {
    if (loaderData) {
      setRules(loaderData.rules || []);
      setMetafieldId(loaderData.metafieldId);
      setShopId(loaderData.shopId);
    }
  }, [loaderData]);

  useEffect(() => {
    if (fetcher.data?.ok && fetcher.data?.metafieldId) {
      setMetafieldId(fetcher.data.metafieldId);
      shopify.toast.show("Block rules saved successfully");
    } else if (fetcher.data?.ok === false) {
      shopify.toast.show(fetcher.data.error || "Failed to save block rules", {
        isError: true,
      });
    }
  }, [fetcher.data, shopify]);

  const saveRulesToServer = (updatedRules) => {
    const formData = new FormData();
    formData.append("rules", JSON.stringify(updatedRules));
    if (metafieldId) {
      formData.append("metafieldId", metafieldId);
    }
    if (shopId) {
      formData.append("shopId", shopId);
    }
    fetcher.submit(formData, { method: "post" });
  };

  const handleSaveRule = (ruleData) => {
    let updatedRules;
    if (editingIndex !== null) {
      updatedRules = [...rules];
      updatedRules[editingIndex] = ruleData;
    } else {
      updatedRules = [...rules, ruleData];
    }

    setRules(updatedRules);
    saveRulesToServer(updatedRules);
    setIsModalOpen(false);
    setEditingIndex(null);
    setEditingRule(null);
  };

  const handleEditRule = (index) => {
    setEditingIndex(index);
    setEditingRule(rules[index]);
    setIsModalOpen(true);
  };

  const handleDeleteRule = (index) => {
    const updatedRules = rules.filter((_, i) => i !== index);
    setRules(updatedRules);
    saveRulesToServer(updatedRules);
  };

  const handleToggleEnabled = (index) => {
    const updatedRules = [...rules];
    updatedRules[index] = {
      ...updatedRules[index],
      enabled: !updatedRules[index].enabled,
    };
    setRules(updatedRules);
    saveRulesToServer(updatedRules);
  };

  const handleOpenModal = () => {
    setEditingIndex(null);
    setEditingRule(null);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingIndex(null);
    setEditingRule(null);
  };

  const availableCountries = useMemo(() => {
    return {
      "US": "United States",
      "CA": "Canada",
      "GB": "United Kingdom",
      "AU": "Australia",
      "DE": "Germany",
      "FR": "France",
      "IT": "Italy",
      "ES": "Spain",
      "NL": "Netherlands",
      "BE": "Belgium",
      "CH": "Switzerland",
      "AT": "Austria",
      "SE": "Sweden",
      "NO": "Norway",
      "DK": "Denmark",
      "FI": "Finland",
      "IE": "Ireland",
      "PT": "Portugal",
      "GR": "Greece",
      "PL": "Poland",
      "CZ": "Czech Republic",
      "HU": "Hungary",
      "RO": "Romania",
      "BG": "Bulgaria",
      "HR": "Croatia",
      "SK": "Slovakia",
      "SI": "Slovenia",
      "LT": "Lithuania",
      "LV": "Latvia",
      "EE": "Estonia",
      "JP": "Japan",
      "CN": "China",
      "IN": "India",
      "KR": "South Korea",
      "SG": "Singapore",
      "MY": "Malaysia",
      "TH": "Thailand",
      "ID": "Indonesia",
      "PH": "Philippines",
      "VN": "Vietnam",
      "BR": "Brazil",
      "MX": "Mexico",
      "AR": "Argentina",
      "CL": "Chile",
      "CO": "Colombia",
      "PE": "Peru",
      "VE": "Venezuela",
      "EC": "Ecuador",
      "BO": "Bolivia",
      "PY": "Paraguay",
      "ZA": "South Africa",
      "EG": "Egypt",
      "NG": "Nigeria",
      "KE": "Kenya",
      "MA": "Morocco",
      "TN": "Tunisia",
      "GH": "Ghana",
      "UG": "Uganda",
      "TZ": "Tanzania",
      "ET": "Ethiopia",
      "NZ": "New Zealand",
      "RU": "Russia",
      "TR": "Turkey",
      "SA": "Saudi Arabia",
      "AE": "United Arab Emirates",
      "IL": "Israel",
      "PK": "Pakistan",
      "BD": "Bangladesh",
      "UA": "Ukraine",
      "CY": "Cyprus",
    };
  }, []);

  return (
    <s-page heading="Country Blocker">
      
      <s-section>
        {/* Country Block Rules Section Header */}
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
            <h2 style={{ fontSize: "20px", fontWeight: 600, marginBottom: "6px", color: "#202124", letterSpacing: "-0.5px" }}>
              Country Block Rules
            </h2>
            <p style={{ color: "#5f6368", fontSize: "13px", lineHeight: "1.6", margin: 0 }}>
              Create rules to block visitors from specific countries. Blocked visitors will see a custom message instead of your store.
            </p>
          </div>
          <button
            onClick={handleOpenModal}
            disabled={fetcher.state === "submitting"}
            onMouseEnter={(e) => {
              if (fetcher.state !== "submitting") {
                e.target.style.backgroundColor = "#006e52";
                e.target.style.boxShadow = "0 2px 8px rgba(0, 96, 82, 0.3)";
              }
            }}
            onMouseLeave={(e) => {
              e.target.style.backgroundColor = "#008060";
              e.target.style.boxShadow = "0 1px 3px rgba(0, 128, 96, 0.2)";
            }}
            style={{
              padding: "12px 24px",
              borderRadius: "10px",
              border: "none",
              backgroundColor: "#008060",
              color: "#ffffff",
              cursor: fetcher.state === "submitting" ? "not-allowed" : "pointer",
              fontSize: "13px",
              fontWeight: 500,
              whiteSpace: "nowrap",
              transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
              boxShadow: "0 1px 3px rgba(0, 128, 96, 0.2)",
              opacity: fetcher.state === "submitting" ? 0.6 : 1,
            }}
          >
            + Add Block Rule
          </button>
        </div>

        <div style={tableStyles.container}>
          <table style={tableStyles.table}>
            <thead>
              <tr>
                <th style={{ ...tableStyles.headerCell, width: "5%" }}>#</th>
                <th style={{ ...tableStyles.headerCell, width: "30%" }}>
                  Blocked Countries
                </th>
                <th style={{ ...tableStyles.headerCell, width: "35%" }}>
                  Block Message
                </th>
                <th style={{ ...tableStyles.headerCell, width: "15%", textAlign: "center" }}>
                  Status
                </th>
                <th style={{ ...tableStyles.headerCell, width: "15%" }}>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {rules.length === 0 ? (
                <tr>
                  <td colSpan="5" style={tableStyles.cell}>
                    <div style={tableStyles.emptyState}>
                      <div style={tableStyles.emptyIcon}>🚫</div>
                      <div style={tableStyles.emptyHeading}>
                        No block rules yet
                      </div>
                      <div style={tableStyles.emptyText}>
                        Click "Add Block Rule" to restrict access from specific countries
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
                    onEdit={handleEditRule}
                    onDelete={handleDeleteRule}
                    onToggleEnabled={handleToggleEnabled}
                    countryNames={availableCountries}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </s-section>

      <s-section>
        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "12px",
            border: "1px solid #e1e3e5",
            boxShadow: "0 1px 3px rgba(0, 0, 0, 0.05)",
            padding: "24px",
            marginTop: "24px",
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: "16px" }}>
            <div style={{ fontSize: "32px" }}>⚠️</div>
            <div style={{ flex: 1 }}>
              <h3 style={{ margin: "0 0 12px 0", fontSize: "16px", fontWeight: 600 }}>
                Important: Enable App Embed
              </h3>
              <div
                style={{
                  backgroundColor: "#fff4e5",
                  border: "1px solid #ffc453",
                  borderRadius: "8px",
                  padding: "12px 16px",
                  marginBottom: "16px",
                }}
              >
                <strong>⚠️ Warning:</strong> Country blocking will only work if the app embed is enabled in your theme settings.
              </div>
              <p style={{ margin: "0 0 16px 0", fontSize: "14px", lineHeight: "1.6" }}>
                To enable country blocking on your store:
              </p>
              <ol style={{ margin: "0 0 16px 0", paddingLeft: "20px", fontSize: "14px", lineHeight: "1.8" }}>
                <li>Go to your Shopify admin</li>
                <li>Navigate to <strong>Online Store → Themes</strong></li>
                <li>Click <strong>Customize</strong> on your active theme</li>
                <li>Click the theme settings icon (⚙️) in the top left</li>
                <li>Scroll down to <strong>App embeds</strong></li>
                <li>Find <strong>Country Blocker</strong> and toggle it ON</li>
                <li>Click <strong>Save</strong></li>
              </ol>
              <a
                href={`https://${shopify.config.shop}/admin/themes/current/editor?context=apps`}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "inline-block",
                  padding: "10px 20px",
                  backgroundColor: "#008060",
                  color: "#ffffff",
                  textDecoration: "none",
                  borderRadius: "8px",
                  fontSize: "14px",
                  fontWeight: 500,
                  transition: "background-color 0.2s ease",
                }}
                onMouseEnter={(e) => {
                  e.target.style.backgroundColor = "#006e52";
                }}
                onMouseLeave={(e) => {
                  e.target.style.backgroundColor = "#008060";
                }}
              >
                Open Theme Editor
              </a>
            </div>
          </div>
        </div>
      </s-section>

      <AddBlockRuleModal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        onSave={handleSaveRule}
        editingRule={editingRule}
        availableCountries={availableCountries}
      />
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};