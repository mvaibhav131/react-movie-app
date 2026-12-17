# VMFlix

A movie and TV discovery app built with React and Vite. Browse titles, explore filtered catalogs, view title details, and open the standalone watch page.

**Live demo:** [vm-flix.netlify.app](https://vm-flix.netlify.app/)


## Features

- Home page with a featured banner and curated Hindi, regional, South dubbed, devotional, trending, popular, top-rated, and upcoming titles.
- Movie and TV discovery with genre, language, and sort filters, plus infinite scrolling.
- Search results, title details, cast information, videos, similar titles, and recommendations.
- Dedicated watch page for movies and TV, with selectable player servers and season/episode controls for TV shows.
- Login and registration pages, responsive layouts, and direct routes for movies and TV shows.
- Movie and TV catalog data, metadata, and artwork provided by [TMDB](https://www.themoviedb.org/).

## Getting started

### Prerequisites

- Node.js and npm
- Network access to the TMDB API

### Install and run locally

```bash
git clone https://github.com/mvaibhav131/vm-flix.git
cd vm-flix
npm install
npm run dev
```

Open the local URL printed by Vite (by default, [http://localhost:5173](http://localhost:5173)).

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local development server. |
| `npm run build` | Create a production build in `dist/`. |
| `npm run preview` | Preview the production build locally. |
| `npm run lint` | Run ESLint on the application source. |

## Routes

| Route | Page |
| --- | --- |
| `/` | Home and featured collections |
| `/explore/movie` | Explore movies |
| `/explore/tv` | Explore TV shows |
| `/search/:query` | Search results |
| `/:mediaType/:id` | Movie or TV show details |
| `/watch/:mediaType/:id` | Standalone watch page |
| `/login` | Login page |
| `/register` | Registration page |

## Built with

- [React](https://react.dev/) and [Vite](https://vite.dev/)
- [Redux Toolkit](https://redux-toolkit.js.org/) and [React Router](https://reactrouter.com/)
- [Sass](https://sass-lang.com/)
- [The Movie Database (TMDB) API](https://developer.themoviedb.org/)

## Credits

This product uses the TMDB API but is not endorsed or certified by TMDB.
