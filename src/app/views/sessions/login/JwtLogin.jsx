// JwtLogin.jsx
import { NavLink, useNavigate } from "react-router-dom";
import { Formik } from "formik";
import * as Yup from "yup";

import Card from "@mui/material/Card";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import TextField from "@mui/material/TextField";
import Grid from "@mui/material/Grid2";
import styled from "@mui/material/styles/styled";
import useTheme from "@mui/material/styles/useTheme";
import LoadingButton from "@mui/lab/LoadingButton";
import Button from "@mui/material/Button";
import GoogleIcon from "@mui/icons-material/Google";            // 🆕
import Divider from "@mui/material/Divider";

import { useGoogleLogin } from "@react-oauth/google";           // 🆕
import useAuth from "app/hooks/useAuth";
import { Paragraph } from "app/components/Typography";

// --------- util
const DISPOSABLE = ["yopmail.com","mailinator.com","guerrillamail.com","tempmail.com"]; // adapte

const emailSchema = Yup.string()
  .trim()
  .lowercase()
  .email("Invalid Email address")
  .matches(/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/, "Invalid Email address")
  .test("domain-part", "Invalid Email domain", (v) => {
    if (!v) return false;
    const domain = v.split("@")[1] || "";
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain);
  })
  .test("no-disposable", "Disposable emails are not allowed", (v) => {
    if (!v) return false;
    const domain = v.split("@")[1]?.toLowerCase();
    return !DISPOSABLE.includes(domain || "");
  })
  .required("Email is required!");

const validationSchema = Yup.object().shape({
  email: emailSchema,
  password: Yup.string().min(6, "Password must be 6 character length").required("Password is required!")
});

const FlexBox = styled(Box)(() => ({ display: "flex" }));
const ContentBox = styled("div")(() => ({
  height: "100%",
  padding: "32px",
  position: "relative",
  background: "rgba(0, 0, 0, 0.01)"
}));
const StyledRoot = styled("div")(() => ({
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  backgroundColor: "#1A2038",
  minHeight: "100% !important",
  "& .card": {
    maxWidth: 800,
    minHeight: 400,
    margin: "1rem",
    display: "flex",
    borderRadius: 12,
    alignItems: "center"
  },
  ".img-wrapper": {
    height: "100%",
    minWidth: 320,
    display: "flex",
    padding: "2rem",
    alignItems: "center",
    justifyContent: "center"
  }
}));

const initialValues = { email: "", password: "", remember: true };

export default function JwtLogin() {
  const theme = useTheme();
  const navigate = useNavigate();
  const { login, loginWithGoogle } = useAuth();           // 🆕 ajoute cette méthode côté context

  const handleFormSubmit = async (values) => {
    try {
      const clean = { ...values, email: values.email.trim().toLowerCase() };  // normalisation
      await login(clean.email, clean.password);
      navigate("/");
    } catch (e) {
      console.error(e);
    }
  };

  // --- Google OAuth (token côté client, on passe au backend via context)
  const googleLogin = useGoogleLogin({
    flow: "implicit",
    onSuccess: async (tokenResponse) => {
      try {
        await loginWithGoogle(tokenResponse.access_token); // à implémenter dans useAuth
        navigate("/");
      } catch (e) {
        console.error("Google login failed:", e);
      }
    },
    onError: (err) => console.error("Google OAuth error:", err)
  });

  return (
    <StyledRoot>
      <Card className="card">
        <Grid container>
          <Grid size={{ sm: 6, xs: 12 }}>
            <div className="img-wrapper">
              <img src="/assets/images/illustrations/dreamer.svg" width="100%" alt="" />
            </div>
          </Grid>

          <Grid size={{ sm: 6, xs: 12 }}>
            <ContentBox>
              <Formik initialValues={initialValues} validationSchema={validationSchema} onSubmit={handleFormSubmit}>
                {({ values, errors, touched, isSubmitting, handleChange, handleBlur, handleSubmit }) => (
                  <form onSubmit={handleSubmit} noValidate>
                    <TextField
                      fullWidth size="small" type="email" name="email" label="Email"
                      variant="outlined" onBlur={handleBlur} value={values.email} onChange={handleChange}
                      helperText={touched.email && errors.email}
                      error={Boolean(errors.email && touched.email)} sx={{ mb: 3 }}
                      autoComplete="email"
                      inputProps={{ inputMode: "email", spellCheck: "false" }}
                    />

                    <TextField
                      fullWidth size="small" name="password" type="password" label="Password"
                      variant="outlined" onBlur={handleBlur} value={values.password} onChange={handleChange}
                      helperText={touched.password && errors.password}
                      error={Boolean(errors.password && touched.password)} sx={{ mb: 1.5 }}
                      autoComplete="current-password"
                    />

                    <FlexBox justifyContent="space-between">
                      <FlexBox gap={1}>
                        <Checkbox size="small" name="remember" onChange={handleChange} checked={values.remember} sx={{ p: 0 }} />
                        <Paragraph>Remember Me</Paragraph>
                      </FlexBox>

                      <NavLink to="/session/forgot-password" style={{ color: theme.palette.primary.main }}>
                        Forgot password?
                      </NavLink>
                    </FlexBox>

                    <LoadingButton type="submit" color="primary" loading={isSubmitting} variant="contained" sx={{ my: 2 }}>
                      Login
                    </LoadingButton>

                    <Divider sx={{ my: 2 }}>or</Divider>

                    <Button
                      fullWidth variant="outlined" startIcon={<GoogleIcon />} onClick={() => googleLogin()}
                      sx={{ textTransform: "none", mb: 1 }}
                    >
                      Continue with Google
                    </Button>

                    <Paragraph>
                      Don&apos;t have an account?
                      <NavLink to="/session/signup" style={{ color: theme.palette.primary.main, marginLeft: 5 }}>
                        Register
                      </NavLink>
                    </Paragraph>
                  </form>
                )}
              </Formik>
            </ContentBox>
          </Grid>
        </Grid>
      </Card>
    </StyledRoot>
  );
}
