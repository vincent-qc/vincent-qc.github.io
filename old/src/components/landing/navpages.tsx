import { Page } from "../../stores/page.store";
import AboutPage from "../about/page";
import ContactPage from "../contact/page";
import ProjectPage from "../projects/page";

const pages = [
  {
    page: Page.ABOUT,
    component: <AboutPage />,
  },
  {
    page: Page.PROJECTS,
    component: <ProjectPage />,
  },
  {
    page: Page.CONTACT,
    component: <ContactPage />,
  },
];

export { pages };
