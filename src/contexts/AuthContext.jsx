import { createContext, useContext, useEffect, useState } from "react";
import { 
  onAuthStateChanged, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut 
} from "firebase/auth";
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp } from "firebase/firestore";
import { auth, db, secondaryAuth } from "../firebase";

const AuthContext = createContext();

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check if Firebase is properly configured
    const isFirebaseConfigured = auth?.app?.options?.apiKey && 
                                auth?.app?.options?.apiKey !== 'your_api_key_here';

    if (!isFirebaseConfigured) {
      console.warn("AuthContext: Firebase not configured. Entering Mock/Demo mode.");
      
      // Setup Dummy session from localStorage if exists
      try {
        const dummyUser = JSON.parse(localStorage.getItem("mockUser"));
        if(dummyUser) {
          setCurrentUser(dummyUser);
          setUserData(dummyUser.userData);
        }
      } catch (e) {
        console.error("Failed to parse mockUser:", e);
      }
      setLoading(false);
      return;
    }

    try {
      const unsubscribe = onAuthStateChanged(auth, async (user) => {
        setCurrentUser(user);
        if (user) {
          try {
            const docRef = doc(db, "users", user.uid);
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
              setUserData(docSnap.data());
            } else {
              console.warn("AuthContext: No user document found for UID:", user.uid);
            }
          } catch (error) {
            console.error("Error fetching user data:", error);
          }
        } else {
          setUserData(null);
        }
        setLoading(false);
      });
      return unsubscribe;
    } catch (error) {
      console.error("Error setting up auth observer:", error);
      setLoading(false);
    }
  }, []);

  async function login(email, password) {
    const isFirebaseConfigured = auth?.app?.options?.apiKey && 
                                auth?.app?.options?.apiKey !== 'your_api_key_here';

    if (!isFirebaseConfigured || auth.app.options.apiKey.includes("Dummy")) {
      const role = email.includes("admin") ? "admin" : (email.includes("company") ? "company" : "intern");
      const user = { uid: "mock123", email };
      // For dummy mode, we'll assume approved if it doesn't contain 'pending'
      const approved = !email.includes("pending");
      const data = { role, name: "Demo User", email, assignedInternId: "mock123", approved };
      setCurrentUser(user);
      setUserData(data);
      localStorage.setItem("mockUser", JSON.stringify({...user, userData: data}));
      return user;
    }
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const docSnap = await getDoc(doc(db, "users", cred.user.uid));
    const data = docSnap.data();
    
    // Normalize role and check for legacy Admin field
    const normalizedRole = data?.role?.toLowerCase();
    const isActuallyAdmin = normalizedRole === 'admin' || data?.Admin === true;

    // If not approved and not admin, sign out and throw error
    if (data && data.approved === false && !isActuallyAdmin) {
      await signOut(auth);
      throw new Error("Your account is pending admin approval. Please wait for an administrator to verify your identity.");
    }
    return cred;
  }

  async function signup(email, password, name, role, extraData = {}) {
    const isFirebaseConfigured = auth?.app?.options?.apiKey && 
                                auth?.app?.options?.apiKey !== 'your_api_key_here';

    if (!isFirebaseConfigured || auth.app.options.apiKey.includes("Dummy")) {
      return login(email, password);
    }
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const user = cred.user;
    
    const newUserData = {
      uid: user.uid,
      email: user.email,
      name,
      role: role.toLowerCase(),
      approved: role.toLowerCase() === 'admin',
      Admin: role.toLowerCase() === 'admin',
      createdAt: serverTimestamp(),
      ...extraData
    };
    
    await setDoc(doc(db, "users", user.uid), newUserData);
    setUserData(newUserData);
    return cred;
  }

  async function createViewerAccount(email, password, name, assignedUserIds = []) {
    const isFirebaseConfigured = auth?.app?.options?.apiKey && 
                                auth?.app?.options?.apiKey !== 'your_api_key_here';

    if (!isFirebaseConfigured || auth.app.options.apiKey.includes("Dummy")) {
      const mockId = "viewer_" + Math.random().toString(36).substr(2, 6);
      const newViewer = {
        uid: mockId,
        email,
        name,
        role: 'viewer',
        assignedUserIds,
        createdAt: new Date().toISOString()
      };
      
      const mockUsers = JSON.parse(localStorage.getItem("mockUsers")) || [];
      mockUsers.push(newViewer);
      localStorage.setItem("mockUsers", JSON.stringify(mockUsers));
      return { user: newViewer };
    }

    // Use secondaryAuth to avoid logging out the admin
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    const user = cred.user;
    
    const newUserData = {
      uid: user.uid,
      email: user.email,
      name,
      role: 'viewer',
      assignedUserIds,
      createdAt: serverTimestamp()
    };
    
    await setDoc(doc(db, "users", user.uid), newUserData);
    
    // Sign out from secondary app immediately to clean up
    await secondaryAuth.signOut();
    
    return cred;
  }

  async function adminCreateUser(email, password, name, role, extraData = {}) {
    const isFirebaseConfigured = auth?.app?.options?.apiKey && 
                                auth?.app?.options?.apiKey !== 'your_api_key_here';

    if (!isFirebaseConfigured || auth.app.options.apiKey.includes("Dummy")) {
      const mockId = "user_" + Math.random().toString(36).substring(2, 8);
      const newUser = {
        uid: mockId,
        email,
        name,
        role: role.toLowerCase(),
        approved: true,
        createdAt: new Date().toISOString(),
        ...extraData
      };
      
      return { user: newUser };
    }

    // Use secondaryAuth to avoid logging out the admin
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    const user = cred.user;
    
    // extraData might contain things like the old 'pending_' ID to delete
    const { pendingUid, ...restExtra } = extraData;

    const newUserData = {
      uid: user.uid,
      email: user.email,
      name,
      role: role.toLowerCase(),
      approved: true,
      createdAt: serverTimestamp(),
      ...restExtra
    };
    
    await setDoc(doc(db, "users", user.uid), newUserData);
    
    // If there was a pending registration document, delete it
    if (pendingUid) {
      await deleteDoc(doc(db, "users", pendingUid));
    }

    // Sign out from secondary app immediately
    await secondaryAuth.signOut();
    
    return cred;
  }

  function logout() {
    const isFirebaseConfigured = auth?.app?.options?.apiKey && 
                                auth?.app?.options?.apiKey !== 'your_api_key_here';

    if (!isFirebaseConfigured || auth.app.options.apiKey.includes("Dummy")) {
      setCurrentUser(null);
      setUserData(null);
      localStorage.removeItem("mockUser");
      localStorage.removeItem("mockLogs");
      return Promise.resolve();
    }
    return signOut(auth);
  }

  const value = {
    currentUser,
    userData,
    loading,
    login,
    signup,
    logout,
    createViewerAccount,
    adminCreateUser
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
}
