// src/screens/home/HomeScreen.tsx
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  ImageBackground,
  ScrollView,
  Alert,
} from "react-native";
import { StackNavigationProp } from "@react-navigation/stack";
import { CommonActions } from "@react-navigation/native";
import { RootStackParamList } from "../../navigation/StackNavigator";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";

// ✅ Firebase
import { auth, db } from "../../config/firebase";
import { signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";

type HomeScreenNavigationProp = StackNavigationProp<RootStackParamList, "Home">;

interface HomeScreenProps {
  navigation: HomeScreenNavigationProp;
}

interface MenuOption {
  id: string;
  title: string;
  image: any;
}

// 🔹 Imágenes
const imgLecciones = require("../../../assets/img5.jpg");
const imgPractica = require("../../../assets/PracticaLibre.jpg");
const imgTeoria = require("../../../assets/TeoriaMus.jpg");
const imgMiAvance = require("../../../assets/MiAvanceGps.png");
const imgRetos = require("../../../assets/Retos.jpg");

// 🔹 Opciones del menú
const menuOptions: MenuOption[] = [
  { id: "lecciones", title: "Lecciones", image: imgLecciones },
  { id: "practica", title: "Práctica libre", image: imgPractica },
  { id: "teoria", title: "Teoría Musical", image: imgTeoria },
  { id: "mi_avance_gps", title: "Mi Avance (GPS)", image: imgMiAvance },
  { id: "retos", title: "Retos Diarios", image: imgRetos },
];

const HomeScreen: React.FC<HomeScreenProps> = ({ navigation }) => {
  const [username, setUsername] = useState<string>("");

  // ✅ Cargar username desde Firestore
  useEffect(() => {
    const loadProfile = async () => {
      try {
        const user = auth.currentUser;
        if (!user) return;

        const ref = doc(db, "users", user.uid);
        const snap = await getDoc(ref);

        if (snap.exists()) {
          const data = snap.data() as any;
          setUsername(data?.username ?? user.displayName ?? "Usuario");
        } else {
          setUsername(user.displayName ?? "Usuario");
        }
      } catch (e) {
        console.log("loadProfile error:", e);
        setUsername(auth.currentUser?.displayName ?? "Usuario");
      }
    };

    loadProfile();
  }, []);

  const greeting = useMemo(() => {
    if (!username) return "Hola 👋";
    return `Hola, ${username} 👋`;
  }, [username]);

  const handleNavigation = (option: MenuOption): void => {
    switch (option.id) {
      case "lecciones":
        navigation.navigate("LessonDetail", { lessonName: option.title });
        break;
      case "teoria":
        navigation.navigate("TheoryLessonDetail", { lessonName: option.title });
        break;
      case "practica":
        navigation.navigate("Metronome");
        break;
      case "mi_avance_gps":
        navigation.navigate("MiAvanceGps");
        break;
      case "retos":
        navigation.navigate("DailyChallenges");
        break;
      default:
        Alert.alert(
          "Próximamente",
          `La sección de ${option.title} no está disponible.`
        );
        break;
    }
  };

  const handleBack = (): void => {
    Alert.alert(
      "Cerrar Sesión",
      "¿Estás seguro de que quieres cerrar sesión?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Aceptar",
          style: "destructive",
          onPress: async () => {
            try {
              await signOut(auth); // ✅ logout real
            } catch (e) {
              console.log("signOut error:", e);
            }

            navigation.dispatch(
              CommonActions.reset({
                index: 0,
                routes: [{ name: "Login" }],
              })
            );
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* Header con Gradiente */}
      <LinearGradient
        colors={["#E860FF", "#60AFFF"]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.headerContainer}
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={handleBack} style={styles.headerLeft}>
            <Ionicons name="chevron-back" size={28} color="#FFFFFF" />
            <View>
              <Text style={styles.headerTitle}>ARMONY</Text>
              <Text style={styles.headerSubtitle}>{greeting}</Text>
            </View>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {/* Grid */}
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <View style={styles.gridContainer}>
          {menuOptions.map((option) => (
            <TouchableOpacity
              key={option.id}
              style={styles.card}
              onPress={() => handleNavigation(option)}
            >
              <ImageBackground
                source={option.image}
                style={styles.cardImage}
                imageStyle={styles.cardImageStyle}
              />
              <Text style={styles.cardTitle}>{option.title}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default HomeScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  headerContainer: {
    paddingTop: 40,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 15,
    paddingBottom: 15,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 6 },
  headerTitle: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "bold",
    marginLeft: 5,
  },
  headerSubtitle: {
    color: "#FFFFFF",
    opacity: 0.9,
    fontSize: 12,
    marginLeft: 5,
    marginTop: 2,
  },
  scrollContainer: { padding: 20 },
  gridContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  card: { width: "48%", marginBottom: 20, alignItems: "center" },
  cardImage: {
    width: "100%",
    height: 140,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F2F1F7",
  },
  cardImageStyle: { borderRadius: 15, resizeMode: "cover" },
  cardTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginTop: 10,
    textAlign: "center",
  },
});
