import "./utils/suppressExtensionErrors";
import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App";
import reportWebVitals from "./reportWebVitals";
import { BrowserRouter } from "react-router-dom";
import "bootstrap/dist/css/bootstrap.min.css";

import { AuthProvider } from "./context/AuthContext";
import { MoviesProvider } from "./context/MoviesContext";
import { DonateProvider } from "./context/DonateContext";
import { FarewellProvider } from "./context/FarewellContext";
import { MusicProvider } from "./context/MusicContext";
import { CommentProvider } from "./context/CommentContext";
import { ThemeProvider } from "./context/ThemeContext";
import { HelmetProvider } from "react-helmet-async";

const root = ReactDOM.createRoot(document.getElementById("root"));

root.render(
  <HelmetProvider>
    <AuthProvider>
      <MoviesProvider>
        <DonateProvider>
          <FarewellProvider>
            <MusicProvider>
              <CommentProvider>
                <ThemeProvider>
                  <BrowserRouter>
                    <App />
                  </BrowserRouter>
                </ThemeProvider>
              </CommentProvider>
            </MusicProvider>
          </FarewellProvider>
        </DonateProvider>
      </MoviesProvider>
    </AuthProvider>
  </HelmetProvider>
);

reportWebVitals();
