// src/app/views/sessions/ForgotPassword.jsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import * as Yup from "yup";
import { Formik } from "formik";

import Card from "@mui/material/Card";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import { styled } from "@mui/material/styles";
import Box from "@mui/material/Box";
import Alert from "@mui/material/Alert";
import LoadingButton from "@mui/lab/LoadingButton";

const StyledRoot = styled("div")(() => ({
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  backgroundColor: "#1A2038",
  minHeight: "100vh !important",
  "& .card": {
    maxWidth: 800,
    margin: "1rem",
    borderRadius: 12
  },
  ".img-wrapper": {
    display: "flex",
    padding: "2rem",
    alignItems: "center",
    justifyContent: "center"
  }
}));
const ContentBox = styled("div")(({ theme }) => ({
  padding: 32,
  background: theme.palette.background.default,
  width: 420
}));

const emailSchema = Yup.object().shape({
  email: Yup.string().trim().lowercase().email("Email invalide").required("Email requis")
});
const resetSchema = Yup.object().shape({
  code: Yup.string().length(6, "Code à 6 chiffres").required("Code requis"),
  newPassword: Yup.string().min(6, "Min 6 caractères").required("Mot de passe requis"),
});

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [serverMsg, setServerMsg] = useState("");
  const [serverErr, setServerErr] = useState("");
  const [email, setEmail] = useState("");

  // API helper
  const post = async (url, body) => {
    const r = await fetch(`http://localhost:4000/api${url}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || "Erreur réseau");
    return j;
  };

  const handleSendCode = async (values, { setSubmitting }) => {
    setServerErr(""); setServerMsg("");
    try {
      const cleanEmail = values.email.trim().toLowerCase();
      await post("/auth/password/forgot", { email: cleanEmail });
      setEmail(cleanEmail);
      setServerMsg("Si un compte existe, un email avec un code vous a été envoyé.");
      setStep(2);
    } catch (e) {
      setServerErr(String(e.message || e));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (values, { setSubmitting }) => {
    setServerErr(""); setServerMsg("");
    try {
      await post("/auth/password/reset", {
        email,
        code: values.code.trim(),
        newPassword: values.newPassword,
      });
      setServerMsg("Mot de passe réinitialisé. Vous pouvez vous connecter.");
      // redirection optionnelle après 1–2s
      setTimeout(() => navigate("/session/signin"), 1200);
    } catch (e) {
      setServerErr(String(e.message || e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <StyledRoot>
      <Card className="card">
        <div className="img-wrapper">
          <img width="300" src="/assets/images/illustrations/dreamer.svg" alt="Illustration" />
        </div>

        <ContentBox>
          {serverErr && <Alert severity="error" sx={{ mb: 2 }}>{serverErr}</Alert>}
          {serverMsg && <Alert severity="success" sx={{ mb: 2 }}>{serverMsg}</Alert>}

          {step === 1 && (
            <Formik initialValues={{ email: "" }} validationSchema={emailSchema} onSubmit={handleSendCode}>
              {({ values, errors, touched, handleChange, handleBlur, handleSubmit, isSubmitting }) => (
                <form onSubmit={handleSubmit} noValidate>
                  <TextField
                    fullWidth label="Email" name="email" type="email" size="small"
                    value={values.email} onChange={handleChange} onBlur={handleBlur}
                    helperText={touched.email && errors.email}
                    error={Boolean(errors.email && touched.email)} sx={{ mb: 2 }}
                  />
                  <LoadingButton type="submit" variant="contained" loading={isSubmitting} fullWidth>
                    Envoyer le code
                  </LoadingButton>

                  <Button fullWidth color="primary" variant="text" onClick={() => navigate(-1)} sx={{ mt: 1.5 }}>
                    Retour
                  </Button>
                </form>
              )}
            </Formik>
          )}

          {step === 2 && (
            <Formik initialValues={{ code: "", newPassword: "" }} validationSchema={resetSchema} onSubmit={handleReset}>
              {({ values, errors, touched, handleChange, handleBlur, handleSubmit, isSubmitting }) => (
                <form onSubmit={handleSubmit} noValidate>
                  <Box sx={{ mb: 1, color: "text.secondary", fontSize: 14 }}>
                    Code envoyé à <b>{email}</b>
                  </Box>

                  <TextField
                    fullWidth label="Code reçu (6 chiffres)" name="code" size="small"
                    value={values.code} onChange={handleChange} onBlur={handleBlur}
                    helperText={touched.code && errors.code}
                    error={Boolean(errors.code && touched.code)} sx={{ mb: 2 }}
                    inputProps={{ inputMode: "numeric", maxLength: 6 }}
                  />

                  <TextField
                    fullWidth label="Nouveau mot de passe" name="newPassword" type="password" size="small"
                    value={values.newPassword} onChange={handleChange} onBlur={handleBlur}
                    helperText={touched.newPassword && errors.newPassword}
                    error={Boolean(errors.newPassword && touched.newPassword)} sx={{ mb: 2 }}
                  />

                  <LoadingButton type="submit" variant="contained" loading={isSubmitting} fullWidth>
                    Réinitialiser le mot de passe
                  </LoadingButton>

                  <Button fullWidth color="primary" variant="text" onClick={() => setStep(1)} sx={{ mt: 1.5 }}>
                    Revenir à l’étape précédente
                  </Button>
                </form>
              )}
            </Formik>
          )}
        </ContentBox>
      </Card>
    </StyledRoot>
  );
}
