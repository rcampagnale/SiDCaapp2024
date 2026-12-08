import { BackHandler, StatusBar, View } from "react-native";
import styles from '../../styles/advices/advices-styles'
import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import InformationParts from "./info-part";
import MainComponent from "./main-data";
import News from "./news";
import SalaryRate from "./salary-rate";
export default function GeneralAdvice(){
    const statusBarHeight: number | undefined = StatusBar.currentHeight;
    const [advice,setAdvice]=useState<string | null>(null)
    const handleAdviceStatus=(value:string | null)=>{
        setAdvice(value)
    }

    useFocusEffect(
        useCallback(() => {
            const onBackPress = () => {
                if (advice !== null) {
                    setAdvice(null)
                    return true
                }
                return false
            }
            const subscription = BackHandler.addEventListener("hardwareBackPress", onBackPress)
            return () => subscription.remove()
        }, [advice]),
    )
    let adviceStatus;
    switch (advice) {
        case 'information':
            adviceStatus = <InformationParts setActionType={handleAdviceStatus}/>
            break;
        case 'salary':
            adviceStatus = <SalaryRate setActionType={handleAdviceStatus}/>
            break;
        case 'news':
            adviceStatus = <News setActionType={handleAdviceStatus}/>
            break;
        default:
            adviceStatus=<MainComponent setActionType={handleAdviceStatus}/>
            break;
    }
    return(
        <View  style={{height:'100%',paddingTop:statusBarHeight}}>
            <View style={styles.container}>
               {adviceStatus}
            </View>
        </View>
    )
}
