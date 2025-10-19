import { memo } from "react";
import { styled, alpha } from "@mui/material/styles";
import Box from "@mui/material/Box";

import useSettings from "app/hooks/useSettings";
import Brand from "app/components/Brand";
import Sidenav from "app/components/Sidenav";
import { themeShadows } from "app/components/MatxTheme/themeColors";
import { sidenavCompactWidth, sideNavWidth } from "app/utils/constant";
import './index.css'; // ou './App.css'

// STYLED COMPONENTS
const SidebarNavRoot = styled("div", {
  shouldForwardProp: (prop) => !["width", "bg", "image"].includes(prop)
})(({ theme, width, image }) => ({
  position: "fixed",
  top: 0,
  left: 0,
  height: "100vh",
  width: width,
  boxShadow: themeShadows[8],
  backgroundRepeat: "no-repeat",
  backgroundPosition: "top",
  backgroundSize: "cover",
  zIndex: 11111111,
  overflow: "hidden",
  color: theme.palette.text.primary,
  transition: "all 250ms ease-in-out",
  background: `linear-gradient(to bottom, ${alpha(theme.palette.primary.main, 0.96)}, ${alpha(
    theme.palette.primary.main,
    0.96
  )}), url(${image})`,
  "&:hover": {
    width: sideNavWidth,
    "& .sidenavHoverShow": { display: "block" },
    "& .compactNavItem": {
      width: "100%",
      maxWidth: "100%",
      "& .nav-bullet": { display: "block" },
      "& .nav-bullet-text": { display: "none" }
    }
  }
}));

const NavListBox = styled("div")({
  height: "100%",
  display: "flex",
  flexDirection: "column"
});

const Layout1Sidenav = () => {
  const { settings } = useSettings();
  const leftSidebar = settings.layout1Settings.leftSidebar;
  const { mode, bgImgURL } = leftSidebar;

  const getSidenavWidth = () => (mode === "compact" ? sidenavCompactWidth : sideNavWidth);

  return (
    <SidebarNavRoot image={bgImgURL} width={getSidenavWidth()}>
      <NavListBox>
        {/* Header: show the Brand logo only (hide the text), no switch */}
        <Box sx={{ px: 2, py: 1.5, minHeight: 64, display: "flex", alignItems: "center" }}>
          <Brand
            // Hide any brand text label; keep the img sizing
            sx={{
              display: "flex",
              alignItems: "center",
              "& img": { height: 36, objectFit: "contain" },
              // common Matx brand text selectors (cover multiple template variants)
              "& .brand__text": { display: "none !important" },
              "& img + span": { display: "none !important" },
              "& span.MuiTypography-root": { display: "none !important" },
                 "& .sidenavHoverShow": { display: "none !important" } 
              
            }}
          />
        </Box>

        {/* Menu */}
        <Sidenav />
      </NavListBox>
    </SidebarNavRoot>
  );
};

export default memo(Layout1Sidenav);
