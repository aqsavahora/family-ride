# Family Ride



A full-stack web application designed to make rides for children safer by connecting parents, children, drivers, and trusted contacts through one coordinated ride-management system.



Family Ride focuses on a key challenge with child transportation: a ride should not simply be requested and accepted. Parents should be able to approve the ride, children should be able to confirm it, and families should be able to follow the ride's progress and communicate throughout the trip.



## Project Highlights



- Multi-role accounts for parents, children, drivers, and trusted contacts

- Parent and child ride confirmation workflow

- Driver acceptance and ride-status tracking

- Interactive ride map with simulated driver location

- Separate parent-to-child, parent-to-driver, and parent-to-trusted-contact messaging

- Emergency/SOS reporting

- In-app notifications

- Driver safety profiles

- Trusted Circle ride sharing

- PostgreSQL database persistence

- Authentication and role-based access control



---



## Screenshots



### Parent Ride Request



Parents can manage children on their account and create ride requests with pickup, destination, and time information.



!\[Parent dashboard](docs/screenshots/parent-dashboard.png)



### Ride Tracking



Each ride moves through a structured series of checkpoints, allowing users to clearly see its current status.



!\[Ride tracking](docs/screenshots/ride-tracking.png)



### Child Dashboard \& Notifications



Children can confirm that they need a requested ride, monitor its progress, communicate with their parent, and receive ride notifications.



!\[Child dashboard](docs/screenshots/child-dashboard.png)



### Driver Tracking



Drivers can accept approved rides, update the ride through each stage, and share a simulated location that appears on the map.



!\[Driver tracking](docs/screenshots/driver-tracking.png)



### Communication \& Emergency Features



Family Ride provides separate messaging channels so communication stays organized and private during a ride.



Parents can communicate directly with:



- their child

- the assigned driver

- trusted contacts who have been given access to the ride



Children and drivers communicate with the parent through their own dedicated chat channels, while trusted contacts can privately message the parent about rides that have been shared with them.



The application also includes an SOS workflow that allows a ride participant to report an emergency. Emergency alerts are prominently displayed to the parent and other authorized users viewing the ride.



!\[Chat and emergency functionality](docs/screenshots/chat-and-safety.png)



### Trusted Circle



Parents can invite trusted adults, such as grandparents or other guardians, to join their Trusted Circle.



The parent controls which individual rides are shared with each trusted contact. Once a ride is shared, the trusted contact receives read-only access to the ride's progress, location, driver information, and emergency alerts.



The parent and trusted contact also receive a \*\*private messaging channel\*\* for that shared ride.



Trusted contacts cannot approve rides, change ride status, manage drivers, or access private parent-to-child and parent-to-driver conversations.



!\[Trusted Circle](docs/screenshots/trusted-circle.png)



---



## How the Ride Workflow Works



Family Ride uses a checkpoint-based ride workflow:



```text

Ride Requested

&#x20;     |

&#x20;     v

Child Confirms

&#x20;     |

&#x20;     v

Parent Approves

&#x20;     |

&#x20;     v

Driver Accepts

&#x20;     |

&#x20;     v

Driver En Route

&#x20;     |

&#x20;     v

Driver Arrives

&#x20;     |

&#x20;     v

Child Picked Up

&#x20;     |

&#x20;     v

Ride In Progress

&#x20;     |

&#x20;     v

Child Dropped Off

&#x20;     |

&#x20;     v

Ride Completed

```



The backend controls these transitions so that important safety checkpoints cannot simply be skipped from the user interface.



For example, a driver cannot begin an unapproved ride. The child first confirms the ride, the parent approves it, and only then can a driver accept it.



---



## Why I Built It



Traditional ride-sharing applications are primarily designed around independent adult passengers.



Family Ride explores how the experience could be redesigned when the passenger is a child and additional coordination and safety checks are needed.



The project was built around three main ideas:



\*\*Confirmation\*\* - Both the child and parent participate in approving the ride.



\*\*Visibility\*\* - Families can monitor ride progress, driver information, notifications, and location information.



\*\*Communication\*\* - Parents can communicate separately with their child, driver, and trusted contacts throughout a ride.



---



## Technology Stack



### Frontend



- React

- JavaScript

- Vite

- Leaflet

- OpenStreetMap

- HTML/CSS



### Backend



- Node.js

- Express.js

- REST API

- JWT authentication

- Password hashing



### Database



- PostgreSQL

- SQL

- UUID-based records



---



## Architecture - In Simple Terms



Family Ride is divided into three main parts:



```text

React Frontend

&#x20;     |

&#x20;     v

Express REST API

&#x20;     |

&#x20;     v

PostgreSQL Database

```



### 1. React Frontend



The frontend is what the user sees and interacts with.



React displays a different interface depending on whether the logged-in user is a parent, child, driver, or trusted contact.



For example, parents can request and approve rides, while drivers see controls for accepting rides and updating ride progress.



### 2. Express Backend



The backend acts as the application's decision-making layer.



When the frontend needs to log someone in, create a ride, send a message, report an emergency, or update a ride's status, it sends a request to the Express API.



The backend checks whether the request is allowed before making changes to the database.



### 3. PostgreSQL Database



PostgreSQL stores the application's persistent data.



This includes information such as:



- users

- children

- rides

- messages

- notifications

- emergency events

- trusted contacts

- ride-sharing permissions



Because this information is stored in a database instead of temporary application memory, the data remains available after the server restarts.



---



## Authentication \& Role-Based Access



Family Ride supports four user roles:



| Role | Main Permissions |

| --- | --- |

| Parent | Create rides, approve rides, manage children, communicate with participants, manage Trusted Circle |

| Child | Confirm rides, view ride status, communicate with parent, report emergencies |

| Driver | Accept approved rides, update ride status, communicate with parent, report emergencies |

| Trusted Contact | View specifically shared rides and privately communicate with the parent |



Parent and driver accounts use email/password authentication.



Children use an access code associated with their account.



Trusted contacts are invited by a parent and create their account using an invitation code.



Authenticated sessions use JSON Web Tokens (JWTs), allowing the backend to identify the user and their role when protected API requests are made.



---



## Safety-Oriented Features



### Multi-Step Ride Approval



The application requires multiple checkpoints before a ride progresses. This prevents a ride from moving directly from a request to an active trip without the appropriate confirmations.



### Driver Safety Profiles



Parents can view driver information including identity, driving, safety, and vehicle verification fields.



The verification data is currently \*\*mock data for prototype purposes\*\* and does not represent real background checks.



### Emergency Reporting



Ride participants can report an emergency and provide a short description of the situation.



The emergency is then displayed prominently to the parent and other authorized users viewing the ride.



### Trusted Circle



Parents can invite another trusted adult and choose which rides that person is allowed to view.



Trusted contacts can monitor specifically shared rides and privately communicate with the parent without receiving unrestricted access to the parent's account or other private ride conversations.



This demonstrates permission-based data sharing rather than simply giving another user access to everything associated with the parent.



---



## Current Prototype Limitations



Family Ride is currently a development prototype.



Some functionality is intentionally simulated:



- Driver background-check information uses seeded demonstration data.

- Driver GPS movement is simulated rather than collected from a physical phone.

- Pickup and drop-off coordinates are generated for demonstration rather than using production geocoding.

- Notifications are currently in-app rather than SMS or mobile push notifications.

- The application currently runs locally rather than as a production deployment.



These features demonstrate the application's architecture and user experience while leaving room for integration with production services in future versions.



---



## Running the Project Locally



### Prerequisites



Install:



- Node.js 20.6+

- PostgreSQL

- npm



### 1. Clone the Repository



```bash

git clone https://github.com/aqsavahora/family-ride.git

cd family-ride

```



### 2. Create the PostgreSQL Database



Create a database named:



```text

family_ride

```



### 3. Configure the Backend



Navigate to the backend:



```bash

cd backend

```



Install dependencies:



```bash

npm install

```



Copy `.env.example` to `.env` and configure the required environment variables.



Example:



```env

DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/family_ride

JWT_SECRET=YOUR_SECRET

```



> `.env` is intentionally excluded from Git because it can contain private credentials and secrets.



Create the database tables and demonstration data:



```bash

npm run migrate

npm run seed

```



Start the backend:



```bash

npm run dev

```



The API runs locally on:



```text

http://localhost:4000

```



### 4. Start the Frontend



Open another terminal from the project's root directory:



```bash

cd frontend

npm install

npm run dev

```



Vite will display the local frontend address, typically:



```text

http://localhost:5173

```



---



## Demo Accounts



After running the seed script, the application includes demonstration accounts for testing the different roles.



### Parent



```text

Email: sam@example.com

Password: password123

```



### Child



```text

Access code: STAR42

```



### Driver



```text

Email: john@example.com

Password: password123

```



Trusted contacts can be created through the parent's Trusted Circle invitation workflow.



---



## Project Structure



```text

family-ride/

|

|-- backend/

|   |-- db/

|   |   |-- schema.sql

|   |   |-- migrate.js

|   |   |-- seed.js

|   |   `-- pool.js

|   |-- middleware/

|   |-- routes/

|   |-- db.js

|   `-- server.js

|

|-- frontend/

|   `-- src/

|       |-- components/

|       |-- App.jsx

|       |-- AuthContext.jsx

|       `-- api.js

|

|-- docs/

|   `-- screenshots/

|

`-- README.md

```



---



## Key Technical Concepts Demonstrated



This project gave me experience working with:



- Full-stack application architecture

- React component-based interfaces

- REST API design

- Asynchronous JavaScript

- PostgreSQL and relational data

- SQL queries and database persistence

- Authentication using JWTs

- Password security

- Role-based authorization

- API route organization

- Multi-user application workflows

- Application state transitions

- Interactive maps

- Role-based and ride-specific messaging

- Emergency and notification workflows

- Error handling

- Environment variables and secret management

- Git and GitHub project organization



---



## Future Improvements



Future versions could include:



- Real mobile GPS using device geolocation

- Real geocoding and route calculation

- Push/SMS notifications

- WebSockets for real-time communication

- Integration with a verified background-check provider

- Mobile application support

- Cloud deployment

- Automated testing and CI/CD

- Improved accessibility and responsive design



---



## What I Learned



Building Family Ride helped me understand how the different parts of a full-stack application work together.



Rather than treating the frontend, backend, and database as separate concepts, this project demonstrates how a user action travels through the entire system: a user interacts with the React interface, the frontend communicates with an API, the backend validates the request, PostgreSQL stores or retrieves the necessary information, and the updated result is returned to the appropriate users.



The project also introduced me to an important software engineering concept: different users should not automatically have the same permissions. Family Ride uses separate roles and ride-specific permissions to control what parents, children, drivers, and trusted contacts can see and change.



The messaging system follows the same idea by separating parent-to-child, parent-to-driver, and parent-to-trusted-contact conversations rather than placing every participant into one unrestricted chat.


