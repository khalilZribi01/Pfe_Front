// JwtRegister.jsx
import { NavLink, useNavigate } from "react-router-dom";
import { Formik } from "formik";
import * as Yup from "yup";

import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Grid from "@mui/material/Grid";
import Checkbox from "@mui/material/Checkbox";
import TextField from "@mui/material/TextField";
import styled from "@mui/material/styles/styled";
import useTheme from "@mui/material/styles/useTheme";
import LoadingButton from "@mui/lab/LoadingButton";
import Button from "@mui/material/Button";
import GoogleIcon from "@mui/icons-material/Google"; // 🆕

import { useGoogleLogin } from "@react-oauth/google"; // 🆕
import useAuth from "app/hooks/useAuth";
import { Paragraph } from "app/components/Typography";

const ContentBox = styled("div")(() => ({
  height: "100%",
  padding: "32px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  background: "rgba(0,0,0,0.01)"
}));
const JWTRegister = styled("div")(() => ({
  background: "#1A2038",
  minHeight: "100vh !important",
  "& .card": {
    maxWidth: 800,
    minHeight: 400,
    margin: "1rem",
    display: "flex",
    borderRadius: 12,
    alignItems: "center"
  }
}));

const DISPOSABLE = ["yopmail.com", "mailinator.com", "guerrillamail.com", "tempmail.com"];
const emailSchema = Yup.string()
  .trim()
  .lowercase()
  .email("Invalid Email address")
  .matches(/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/, "Invalid Email address")
  .test("domain-part", "Invalid Email domain", (v) => {
    if (!v) return false;
    const d = v.split("@")[1] || "";
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d);
  })
  .test("no-disposable", "Disposable emails are not allowed", (v) => {
    if (!v) return false;
    const d = v.split("@")[1]?.toLowerCase();
    return !DISPOSABLE.includes(d || "");
  })
  .required("Email is required!");
// en haut du fichier
const STRONG_PWD = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^\w\s]).{8,}$/;

const validationSchema = Yup.object().shape({
  password: Yup.string()
    .required("Password is required!")
    .matches(
      STRONG_PWD,
      "Min 8 chars, avec au moins 1 minuscule, 1 majuscule, 1 chiffre et 1 symbole"
    ),
  email: emailSchema,
  username: Yup.string().required("Username is required!"),
  role: Yup.string().oneOf(["client", "agent"], "Rôle invalide").required("Le rôle est requis")
});

const initialValues = { email: "", password: "", username: "", role: "client", remember: true };

export default function JwtRegister() {
  const theme = useTheme();
  const { register, loginWithGoogle } = useAuth(); // 🆕
  const navigate = useNavigate();

  const handleFormSubmit = async (values, { setSubmitting }) => {
    try {
      const clean = {
        ...values,
        email: values.email.trim().toLowerCase()
      };
      await register(clean.email, clean.username, clean.password, clean.role);
      navigate("/session/signin");
    } catch (e) {
      console.error("❌ Erreur d’inscription :", e);
    } finally {
      setSubmitting(false);
    }
  };

  const googleLogin = useGoogleLogin({
    flow: "implicit",
    onSuccess: async (tokenResponse) => {
      try {
        await loginWithGoogle(tokenResponse.access_token); // crée/associe le compte côté serveur
        navigate("/"); // ou /session/signin si tu préfères
      } catch (e) {
        console.error("Google sign-up failed:", e);
      }
    },
    onError: (err) => console.error("Google OAuth error:", err)
  });

  return (
    <JWTRegister>
      <Card className="card">
        <Grid container>
          <Grid item md={6} xs={12}>
            <ContentBox>
              <img
                width="100%"
                alt="Register"
                src="/assets/images/illustrations/posting_photo.svg"
              />
            </ContentBox>
          </Grid>

          <Grid item md={6} xs={12}>
            <Box p={4} height="100%">
              <Formik
                initialValues={initialValues}
                validationSchema={validationSchema}
                onSubmit={handleFormSubmit}
              >
                {({
                  values,
                  errors,
                  touched,
                  isSubmitting,
                  handleChange,
                  handleBlur,
                  handleSubmit
                }) => (
                  <form onSubmit={handleSubmit} noValidate>
                    <TextField
                      fullWidth
                      size="small"
                      type="text"
                      name="username"
                      label="Username"
                      variant="outlined"
                      onBlur={handleBlur}
                      value={values.username}
                      onChange={handleChange}
                      helperText={touched.username && errors.username}
                      error={Boolean(errors.username && touched.username)}
                      sx={{ mb: 3 }}
                      autoComplete="username"
                    />

                    <TextField
                      select
                      fullWidth
                      size="small"
                      name="role"
                      label="Rôle"
                      variant="outlined"
                      value={values.role}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      error={Boolean(errors.role && touched.role)}
                      helperText={touched.role && errors.role}
                      sx={{ mb: 3 }}
                      SelectProps={{ native: true }}
                    >
                      <option value="client">Client</option>
                      <option value="agent">Agent</option>
                    </TextField>

                    <TextField
                      fullWidth
                      size="small"
                      type="email"
                      name="email"
                      label="Email"
                      variant="outlined"
                      onBlur={handleBlur}
                      value={values.email}
                      onChange={handleChange}
                      helperText={touched.email && errors.email}
                      error={Boolean(errors.email && touched.email)}
                      sx={{ mb: 3 }}
                      autoComplete="email"
                    />

                    <TextField
                      fullWidth
                      size="small"
                      name="password"
                      type="password"
                      label="Password"
                      variant="outlined"
                      onBlur={handleBlur}
                      value={values.password}
                      onChange={handleChange}
                      helperText={touched.password && errors.password}
                      error={Boolean(errors.password && touched.password)}
                      sx={{ mb: 2 }}
                      autoComplete="new-password"
                    />

                    <Box display="flex" alignItems="center" gap={1}>
                      <Checkbox
                        size="small"
                        name="remember"
                        onChange={handleChange}
                        checked={values.remember}
                        sx={{ p: 0 }}
                      />
                      <Paragraph fontSize={13}>
                        I have read and agree to the terms of service.
                      </Paragraph>
                    </Box>

                    <LoadingButton
                      type="submit"
                      color="primary"
                      variant="contained"
                      loading={isSubmitting}
                      sx={{ mb: 2, mt: 3 }}
                    >
                      Register
                    </LoadingButton>

          

                    <Paragraph sx={{ mt: 2 }}>
                      Already have an account?
                      <NavLink
                        to="/session/signin"
                        style={{ color: theme.palette.primary.main, marginLeft: 5 }}
                      >
                        Login
                      </NavLink>
                    </Paragraph>
                  </form>
                )}
              </Formik>
            </Box>
          </Grid>
        </Grid>
      </Card>
    </JWTRegister>
  );
}
